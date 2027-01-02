import { NextRequest, NextResponse } from "next/server";
import { getCurrentWorkspaceId } from "@/lib/workspace-access";
import { resolveDashboardInstagramAccount } from "@/lib/instagram-accounts";
import {
  extractReelTranscript,
  getStoredReelTranscript,
  listStoredReelTranscripts,
  saveReelScript,
} from "@/lib/transcripts/extract";

export const maxDuration = 180;

async function resolveAccount(request: NextRequest) {
  const workspaceId = await getCurrentWorkspaceId();
  if (!workspaceId) {
    return {
      error: NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      ),
    };
  }

  const instagramAccountId =
    request.nextUrl.searchParams.get("instagramAccountId");
  const account = await resolveDashboardInstagramAccount(
    workspaceId,
    instagramAccountId
  );
  if (!account) {
    return {
      error: NextResponse.json(
        { success: false, error: "Instagram account not connected" },
        { status: 400 }
      ),
    };
  }

  return { workspaceId, account };
}

export async function GET(request: NextRequest) {
  const resolved = await resolveAccount(request);
  if ("error" in resolved && resolved.error) return resolved.error;

  const mediaId = request.nextUrl.searchParams.get("mediaId");
  if (!mediaId) {
    const data = await listStoredReelTranscripts(resolved.account.id);
    return NextResponse.json({ success: true, data });
  }

  const data = await getStoredReelTranscript({
    instagramAccountId: resolved.account.id,
    mediaId,
  });
  return NextResponse.json({ success: true, data });
}

export async function PATCH(request: NextRequest) {
  const workspaceId = await getCurrentWorkspaceId();
  if (!workspaceId) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json().catch(() => ({}))) as {
      mediaId?: string;
      instagramAccountId?: string;
      permalink?: string;
      script?: string;
    };
    if (!body.mediaId) {
      return NextResponse.json(
        { success: false, error: "mediaId is required" },
        { status: 400 }
      );
    }
    if (typeof body.script !== "string") {
      return NextResponse.json(
        { success: false, error: "script is required" },
        { status: 400 }
      );
    }

    const account = await resolveDashboardInstagramAccount(
      workspaceId,
      body.instagramAccountId ?? null
    );
    if (!account) {
      return NextResponse.json(
        { success: false, error: "Instagram account not connected" },
        { status: 400 }
      );
    }

    const data = await saveReelScript({
      workspaceId,
      instagramAccountId: account.id,
      mediaId: body.mediaId,
      permalink: body.permalink,
      script: body.script,
    });
    return NextResponse.json({ success: true, data });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Could not save the script",
      },
      { status: 400 }
    );
  }
}

export async function POST(request: NextRequest) {
  const workspaceId = await getCurrentWorkspaceId();
  if (!workspaceId) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json().catch(() => ({}))) as {
      mediaId?: string;
      instagramAccountId?: string;
      permalink?: string;
      refresh?: boolean;
    };
    if (!body.mediaId) {
      return NextResponse.json(
        { success: false, error: "mediaId is required" },
        { status: 400 }
      );
    }

    const account = await resolveDashboardInstagramAccount(
      workspaceId,
      body.instagramAccountId ?? null
    );
    if (!account) {
      return NextResponse.json(
        { success: false, error: "Instagram account not connected" },
        { status: 400 }
      );
    }

    const data = await extractReelTranscript({
      workspaceId,
      account,
      mediaId: body.mediaId,
      permalink: body.permalink,
      refresh: Boolean(body.refresh),
    });
    return NextResponse.json({ success: true, data });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error:
          err instanceof Error ? err.message : "Could not extract the transcript",
      },
      { status: 400 }
    );
  }
}
