import { NextRequest, NextResponse } from "next/server";
import { getCurrentWorkspaceContext } from "@/lib/workspace-access";
import { resolveDashboardInstagramAccount } from "@/lib/instagram-accounts";
import {
  createContentScript,
  deleteContentScript,
  listContentScripts,
  updateContentScript,
} from "@/lib/scripts/content-scripts";

async function resolveAccount(instagramAccountId?: string | null) {
  const context = await getCurrentWorkspaceContext();
  if (!context) {
    return {
      error: NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      ),
    };
  }
  const account = await resolveDashboardInstagramAccount(
    context.workspaceId,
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
  return { context, account };
}

export async function GET(request: NextRequest) {
  const resolved = await resolveAccount(
    request.nextUrl.searchParams.get("instagramAccountId")
  );
  if ("error" in resolved && resolved.error) return resolved.error;
  const data = await listContentScripts(resolved.account.id);
  return NextResponse.json({ success: true, data });
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      instagramAccountId?: string;
      title?: string;
      script?: string;
      caption?: string;
      mediaId?: string;
      permalink?: string;
      plannedDate?: string;
      plannedTime?: string;
    };
    const resolved = await resolveAccount(body.instagramAccountId);
    if ("error" in resolved && resolved.error) return resolved.error;
    const data = await createContentScript({
      workspaceId: resolved.context.workspaceId,
      instagramAccountId: resolved.account.id,
      title: body.title,
      script: body.script,
      caption: body.caption,
      mediaId: body.mediaId,
      permalink: body.permalink,
      plannedDate: body.plannedDate,
      plannedTime: body.plannedTime,
    });
    return NextResponse.json({ success: true, data });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Could not create the script",
      },
      { status: 400 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json().catch(() => ({}))) as {
      id?: string;
      title?: string;
      script?: string;
      caption?: string | null;
      permalink?: string | null;
      plannedDate?: string | null;
      plannedTime?: string | null;
      hostedMediaId?: string | null;
      hostedCoverId?: string | null;
    };
    if (!body.id) {
      return NextResponse.json(
        { success: false, error: "id is required" },
        { status: 400 }
      );
    }
    const data = await updateContentScript({
      workspaceId: context.workspaceId,
      id: body.id,
      title: body.title,
      script: body.script,
      caption: body.caption,
      permalink: body.permalink,
      plannedDate: body.plannedDate,
      plannedTime: body.plannedTime,
      hostedMediaId: body.hostedMediaId,
      hostedCoverId: body.hostedCoverId,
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

export async function DELETE(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }
  try {
    const id = request.nextUrl.searchParams.get("id");
    if (!id) {
      return NextResponse.json(
        { success: false, error: "id is required" },
        { status: 400 }
      );
    }
    await deleteContentScript({ workspaceId: context.workspaceId, id });
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Could not delete the script",
      },
      { status: 400 }
    );
  }
}
