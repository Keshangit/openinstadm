import { prisma } from "@/lib/db/client";
import { getWorkspaceInstagramAccount } from "@/lib/instagram-accounts";
import { istLocalToUtc } from "@/lib/calendar/ist";
import {
  finishInstagramPublish,
  publishInstagramMedia,
  resolvePublishCoverUrl,
  resolvePublishMediaUrl,
} from "@/lib/publish/instagram";
import { getPublishMedia, hostedMediaUrl } from "@/lib/publish/media-store";
import { hostRemotePublishMedia } from "@/lib/publish/remote-media";
import { describeError, isTransientPublishError } from "@/lib/publish/errors";
import { getBaseUrl } from "@/lib/env";

const RETRY_WINDOW_MS = 6 * 60 * 60 * 1000;
const RECOVERY_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

function hostedExpiry(scheduledAt: Date): Date {
  return new Date(Math.max(scheduledAt.getTime(), Date.now()) + 48 * 60 * 60 * 1000);
}

function isOwnHostedUrl(url: string): boolean {
  const base = getBaseUrl().replace(/\/$/, "");
  return url.startsWith(`${base}/api/publish-media/`);
}

async function hostIfRemote(params: {
  workspaceId: string;
  url: string;
  purpose: "media" | "cover";
  expiresAt: Date;
}): Promise<{ url: string; hostedId: string | null }> {
  if (isOwnHostedUrl(params.url)) {
    return { url: params.url, hostedId: null };
  }
  const hosted = await hostRemotePublishMedia({
    workspaceId: params.workspaceId,
    url: params.url,
    purpose: params.purpose,
    expiresAt: params.expiresAt,
  });
  return { url: hosted.url, hostedId: hosted.id };
}

export async function createScheduledPost(params: {
  workspaceId: string;
  instagramAccountId?: string | null;
  mediaType?: "IMAGE" | "REELS";
  mediaUrl?: string | null;
  hostedMediaId?: string | null;
  coverUrl?: string | null;
  hostedCoverId?: string | null;
  caption?: string | null;
  trialReel?: boolean;
  graduationStrategy?: "MANUAL" | "SS_PERFORMANCE";
  shareToFeed?: boolean;
  date: string;
  time: string;
}) {
  const scheduledAt = istLocalToUtc(params.date, params.time);
  if (scheduledAt.getTime() <= Date.now() + 60_000) {
    throw new Error("Schedule the post at least one minute in the future, IST");
  }

  const account = await getWorkspaceInstagramAccount(
    params.workspaceId,
    params.instagramAccountId ?? null
  );
  if (!account) {
    throw new Error("Connect Instagram before scheduling content");
  }

  const mediaType = params.mediaType ?? "REELS";
  if (params.trialReel && mediaType !== "REELS") {
    throw new Error("Trial posts must be reels");
  }

  const expiresAt = hostedExpiry(scheduledAt);
  let mediaUrl: string;
  let hostedMediaId: string | null = params.hostedMediaId ?? null;
  if (hostedMediaId) {
    const hosted = await getPublishMedia(hostedMediaId);
    if (!hosted || hosted.workspaceId !== params.workspaceId) {
      throw new Error("Hosted media not found or expired");
    }
    mediaUrl = hostedMediaUrl(hosted.id);
    await prisma.publishMedia.update({
      where: { id: hosted.id },
      data: { expiresAt },
    });
  } else {
    const remoteUrl = await resolvePublishMediaUrl({
      workspaceId: params.workspaceId,
      mediaUrl: params.mediaUrl,
    });
    try {
      const hosted = await hostIfRemote({
        workspaceId: params.workspaceId,
        url: remoteUrl,
        purpose: "media",
        expiresAt,
      });
      mediaUrl = hosted.url;
      hostedMediaId = hosted.hostedId;
    } catch {
      mediaUrl = remoteUrl;
    }
  }

  const cover = await resolvePublishCoverUrl({
    workspaceId: params.workspaceId,
    mediaType,
    coverUrl: params.coverUrl,
    hostedCoverId: params.hostedCoverId,
  });
  let coverUrl = cover.coverUrl;
  let hostedCoverId = cover.hostedCoverId;
  if (coverUrl && !hostedCoverId) {
    try {
      const hostedCover = await hostIfRemote({
        workspaceId: params.workspaceId,
        url: coverUrl,
        purpose: "cover",
        expiresAt,
      });
      coverUrl = hostedCover.url;
      hostedCoverId = hostedCover.hostedId;
    } catch {
      // Keep the original cover URL if this server cannot copy it yet.
    }
  }
  if (hostedCoverId) {
    await prisma.publishMedia.update({
      where: { id: hostedCoverId },
      data: { expiresAt },
    });
  }

  return prisma.scheduledPost.create({
    data: {
      workspaceId: params.workspaceId,
      instagramAccountId: account.id,
      mediaType,
      mediaUrl,
      hostedMediaId,
      coverUrl,
      hostedCoverId,
      caption: params.caption?.trim() || null,
      trialReel: Boolean(params.trialReel),
      graduationStrategy: params.trialReel
        ? params.graduationStrategy ?? "MANUAL"
        : null,
      shareToFeed: params.shareToFeed ?? true,
      scheduledAt,
    },
  });
}

export async function listScheduledPosts(
  workspaceId: string,
  instagramAccountId?: string | null
) {
  return prisma.scheduledPost.findMany({
    where: {
      workspaceId,
      ...(instagramAccountId ? { instagramAccountId } : {}),
    },
    orderBy: { scheduledAt: "asc" },
    include: {
      instagramAccount: { select: { username: true } },
    },
  });
}

export async function cancelScheduledPost(workspaceId: string, id: string) {
  const existing = await prisma.scheduledPost.findFirst({
    where: { id, workspaceId },
  });
  if (!existing) throw new Error("Scheduled post not found");
  if (existing.status !== "SCHEDULED" && existing.status !== "FAILED") {
    throw new Error("Only scheduled or failed posts can be cancelled");
  }
  return prisma.scheduledPost.update({
    where: { id },
    data: { status: "CANCELLED" },
  });
}

async function ensureHostedPostMedia(post: {
  id: string;
  workspaceId: string;
  mediaUrl: string;
  hostedMediaId: string | null;
  coverUrl: string | null;
  hostedCoverId: string | null;
  scheduledAt: Date;
}) {
  const expiresAt = hostedExpiry(post.scheduledAt);
  let mediaUrl = post.mediaUrl;
  let hostedMediaId = post.hostedMediaId;
  let coverUrl = post.coverUrl;
  let hostedCoverId = post.hostedCoverId;

  if (hostedMediaId) {
    const hosted = await getPublishMedia(hostedMediaId);
    if (!hosted) {
      throw new Error("Hosted media expired before publish");
    }
    mediaUrl = hostedMediaUrl(hosted.id);
  } else {
    try {
      const hosted = await hostIfRemote({
        workspaceId: post.workspaceId,
        url: post.mediaUrl,
        purpose: "media",
        expiresAt,
      });
      mediaUrl = hosted.url;
      hostedMediaId = hosted.hostedId;
    } catch {
      mediaUrl = post.mediaUrl;
    }
  }

  if (hostedCoverId) {
    const hosted = await getPublishMedia(hostedCoverId);
    if (!hosted) {
      coverUrl = null;
      hostedCoverId = null;
    } else {
      coverUrl = hostedMediaUrl(hosted.id);
    }
  } else if (coverUrl) {
    try {
      const hosted = await hostIfRemote({
        workspaceId: post.workspaceId,
        url: coverUrl,
        purpose: "cover",
        expiresAt,
      });
      coverUrl = hosted.url;
      hostedCoverId = hosted.hostedId;
    } catch {
      // A dead cover URL should not block the reel. Instagram can use the first frame.
      coverUrl = null;
      hostedCoverId = null;
    }
  }

  await prisma.scheduledPost.update({
    where: { id: post.id },
    data: { mediaUrl, hostedMediaId, coverUrl, hostedCoverId },
  });

  return { mediaUrl, coverUrl };
}

export async function retryScheduledPost(workspaceId: string, id: string) {
  const existing = await prisma.scheduledPost.findFirst({
    where: { id, workspaceId },
  });
  if (!existing) throw new Error("Scheduled post not found");
  if (existing.status !== "FAILED" && existing.status !== "SCHEDULED") {
    throw new Error("Only failed or scheduled posts can be retried");
  }
  await ensureHostedPostMedia(existing);
  return prisma.scheduledPost.update({
    where: { id: existing.id },
    data: { status: "SCHEDULED", error: null },
  });
}

export async function publishDueScheduledPosts(limit = 5) {
  const now = new Date();
  const due = await prisma.scheduledPost.findMany({
    where: {
      scheduledAt: { lte: now },
      OR: [
        { status: { in: ["SCHEDULED", "PUBLISHING"] } },
        {
          status: "FAILED",
          scheduledAt: { gte: new Date(now.getTime() - RECOVERY_WINDOW_MS) },
        },
      ],
    },
    orderBy: { scheduledAt: "asc" },
    take: limit,
    include: { instagramAccount: true },
  });

  const results = [];
  for (const post of due) {
    if (
      post.status === "FAILED" &&
      (!post.error || !isTransientPublishError(post.error))
    ) {
      continue;
    }

    const claimed = await prisma.scheduledPost.updateMany({
      where: {
        id: post.id,
        status: { in: ["SCHEDULED", "PUBLISHING", "FAILED"] },
      },
      data: { status: "PUBLISHING", error: null },
    });
    if (claimed.count === 0) continue;

    try {
      const hosted = post.containerId
        ? { mediaUrl: post.mediaUrl, coverUrl: post.coverUrl }
        : await ensureHostedPostMedia(post);

      const result = post.containerId
        ? await finishInstagramPublish({
            account: post.instagramAccount,
            containerId: post.containerId,
          })
        : await publishInstagramMedia({
            account: post.instagramAccount,
            mediaType: post.mediaType === "IMAGE" ? "IMAGE" : "REELS",
            mediaUrl: hosted.mediaUrl,
            caption: post.caption ?? undefined,
            coverUrl: hosted.coverUrl ?? undefined,
            shareToFeed: post.shareToFeed,
            trialGraduationStrategy: post.trialReel
              ? post.graduationStrategy === "SS_PERFORMANCE"
                ? "SS_PERFORMANCE"
                : "MANUAL"
              : undefined,
          });

      if (result.status === "processing") {
        await prisma.scheduledPost.update({
          where: { id: post.id },
          data: {
            status: "PUBLISHING",
            containerId: result.containerId,
          },
        });
        results.push({ id: post.id, status: "processing" });
        continue;
      }

      await prisma.scheduledPost.update({
        where: { id: post.id },
        data: {
          status: "PUBLISHED",
          publishedMediaId: result.mediaId,
          permalink: result.permalink,
          error: null,
        },
      });
      results.push({ id: post.id, status: "published" });
    } catch (err) {
      const message = describeError(err);
      const retry =
        isTransientPublishError(message) &&
        now.getTime() - post.scheduledAt.getTime() < RETRY_WINDOW_MS;
      await prisma.scheduledPost.update({
        where: { id: post.id },
        data: {
          status: retry ? "SCHEDULED" : "FAILED",
          error: message,
        },
      });
      results.push({
        id: post.id,
        status: retry ? "retrying" : "failed",
        error: message,
      });
    }
  }

  return results;
}
