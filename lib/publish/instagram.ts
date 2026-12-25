import type { InstagramAccount } from "@/app/generated/prisma/client";
import { decryptToken } from "@/lib/meta/oauth";
import { PermissionError } from "@/lib/meta/client";
import {
  createPublishContainer,
  getPublishedMedia,
  publishContainer,
  waitForContainerReady,
  type TrialGraduationStrategy,
} from "@/lib/meta/publish";
import { getPublishMedia, hostedMediaUrl } from "@/lib/publish/media-store";

export async function resolvePublishMediaUrl(params: {
  workspaceId: string;
  mediaUrl?: string | null;
  hostedMediaId?: string | null;
}): Promise<string> {
  if (params.hostedMediaId) {
    const hosted = await getPublishMedia(params.hostedMediaId);
    if (!hosted || hosted.workspaceId !== params.workspaceId) {
      throw new Error("Hosted media not found or expired");
    }
    return hostedMediaUrl(hosted.id);
  }
  const mediaUrl = params.mediaUrl?.trim();
  if (!mediaUrl) {
    throw new Error("Provide a public mediaUrl or hostedMediaId");
  }
  let parsed: URL;
  try {
    parsed = new URL(mediaUrl);
  } catch {
    throw new Error("mediaUrl must be a valid URL");
  }
  if (parsed.protocol !== "https:") {
    throw new Error("mediaUrl must be a public HTTPS URL");
  }
  return mediaUrl;
}

export async function publishInstagramMedia(params: {
  account: Pick<InstagramAccount, "instagramId" | "accessToken" | "username">;
  mediaType: "IMAGE" | "REELS";
  mediaUrl: string;
  caption?: string;
  shareToFeed?: boolean;
  trialGraduationStrategy?: TrialGraduationStrategy;
}) {
  const accessToken = decryptToken(params.account.accessToken);
  try {
    const containerId = await createPublishContainer({
      accessToken,
      instagramId: params.account.instagramId,
      mediaType: params.mediaType,
      mediaUrl: params.mediaUrl,
      caption: params.caption,
      shareToFeed: params.shareToFeed,
      trialGraduationStrategy: params.trialGraduationStrategy,
    });

    const status = await waitForContainerReady(accessToken, containerId);
    if (status !== "FINISHED" && status !== "PUBLISHED") {
      return {
        status: "processing" as const,
        containerId,
        message:
          "Instagram is still processing the video. Call finish_instagram_publish with this containerId.",
      };
    }

    const mediaId =
      status === "PUBLISHED"
        ? containerId
        : await publishContainer({
            accessToken,
            instagramId: params.account.instagramId,
            containerId,
          });
    const media = await getPublishedMedia(accessToken, mediaId);
    return {
      status: "published" as const,
      mediaId,
      permalink: media.permalink ?? null,
      username: params.account.username,
      trialReel: Boolean(params.trialGraduationStrategy),
    };
  } catch (err) {
    if (err instanceof PermissionError) {
      throw new Error(
        "Instagram publish permission is missing. Enable instagram_business_content_publish on the Meta app, then reconnect Instagram in Settings."
      );
    }
    throw err;
  }
}

export async function finishInstagramPublish(params: {
  account: Pick<InstagramAccount, "instagramId" | "accessToken" | "username">;
  containerId: string;
}) {
  const accessToken = decryptToken(params.account.accessToken);
  const status = await waitForContainerReady(accessToken, params.containerId);
  if (status !== "FINISHED" && status !== "PUBLISHED") {
    return {
      status: "processing" as const,
      containerId: params.containerId,
    };
  }
  const mediaId =
    status === "PUBLISHED"
      ? params.containerId
      : await publishContainer({
          accessToken,
          instagramId: params.account.instagramId,
          containerId: params.containerId,
        });
  const media = await getPublishedMedia(accessToken, mediaId);
  return {
    status: "published" as const,
    mediaId,
    permalink: media.permalink ?? null,
    username: params.account.username,
  };
}
