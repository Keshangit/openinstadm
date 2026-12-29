import { NextRequest, NextResponse } from "next/server";
import { getCurrentWorkspaceContext } from "@/lib/workspace-access";
import { getWorkspaceInstagramAccount } from "@/lib/instagram-accounts";
import { parseInspirationReelUrl } from "@/lib/scripts/inspiration-url";
import {
  createContentScript,
  updateContentScript,
} from "@/lib/scripts/content-scripts";
import { prisma } from "@/lib/db/client";
import { extractInspirationTranscript } from "@/lib/transcripts/extract";

export const maxDuration = 180;

export async function POST(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json().catch(() => ({}))) as {
      url?: string;
      instagramAccountId?: string;
    };
    const inspiration = parseInspirationReelUrl(body.url ?? "");
    const account = await getWorkspaceInstagramAccount(
      context.workspaceId,
      body.instagramAccountId ?? null
    );
    if (!account) {
      return NextResponse.json(
        { success: false, error: "Instagram account not connected" },
        { status: 400 }
      );
    }

    const extracted = await extractInspirationTranscript(inspiration.url);
    const transcript = extracted.transcript ?? "";
    const mediaId = `inspiration:${inspiration.shortcode}`;
    const existing = await prisma.contentScript.findUnique({
      where: {
        instagramAccountId_mediaId: {
          instagramAccountId: account.id,
          mediaId,
        },
      },
    });
    const keepRewrite = Boolean(
      existing?.script && existing.script !== existing.sourceScript
    );

    const data = existing
      ? await updateContentScript({
          workspaceId: context.workspaceId,
          id: existing.id,
          sourceScript: transcript,
          script: keepRewrite ? existing.script : transcript,
          permalink: inspiration.url,
        })
      : await createContentScript({
          workspaceId: context.workspaceId,
          instagramAccountId: account.id,
          title: `Inspiration ${inspiration.shortcode}`,
          sourceScript: transcript,
          script: transcript,
          mediaId,
          permalink: inspiration.url,
        });

    return NextResponse.json({ success: true, data });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Could not extract the script",
      },
      { status: 400 }
    );
  }
}
