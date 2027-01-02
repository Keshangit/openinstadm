import { prisma } from "@/lib/db/client";
import { parseInspirationReelUrl } from "@/lib/scripts/inspiration-url";
import {
  createContentScript,
  updateContentScript,
  type ContentScriptView,
} from "@/lib/scripts/content-scripts";
import { extractInspirationTranscript } from "@/lib/transcripts/extract";

export async function extractAndSaveInspirationScript(params: {
  workspaceId: string;
  instagramAccountId: string;
  url: string;
}): Promise<ContentScriptView> {
  const inspiration = parseInspirationReelUrl(params.url);
  const extracted = await extractInspirationTranscript(inspiration.url);
  const transcript = extracted.transcript ?? "";
  const mediaId = `inspiration:${inspiration.shortcode}`;
  const existing = await prisma.contentScript.findUnique({
    where: {
      instagramAccountId_mediaId: {
        instagramAccountId: params.instagramAccountId,
        mediaId,
      },
    },
  });
  const keepRewrite = Boolean(
    existing?.script && existing.script !== existing.sourceScript
  );

  if (existing) {
    return updateContentScript({
      workspaceId: params.workspaceId,
      id: existing.id,
      sourceScript: transcript,
      script: keepRewrite ? existing.script : transcript,
      permalink: inspiration.url,
    });
  }

  return createContentScript({
    workspaceId: params.workspaceId,
    instagramAccountId: params.instagramAccountId,
    title: `Inspiration ${inspiration.shortcode}`,
    sourceScript: transcript,
    script: transcript,
    mediaId,
    permalink: inspiration.url,
  });
}
