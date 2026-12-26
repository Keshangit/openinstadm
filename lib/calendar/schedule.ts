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
      data: {
        expiresAt: new Date(scheduledAt.getTime() + 24 * 60 * 60 * 1000),
      },
    });
  } else {
    mediaUrl = await resolvePublishMediaUrl({
      workspaceId: params.workspaceId,
      mediaUrl: params.mediaUrl,
    });
  }

  const cover = await resolvePublishCoverUrl({
    workspaceId: params.workspaceId,
    mediaType,
    coverUrl: params.coverUrl,
    hostedCoverId: params.hostedCoverId,
  });
  if (cover.hostedCoverId) {
    await prisma.publishMedia.update({
      where: { id: cover.hostedCoverId },
      data: {
        expiresAt: new Date(scheduledAt.getTime() + 24 * 60 * 60 * 1000),
      },
    });
  }

  return prisma.scheduledPost.create({
    data: {
      workspaceId: params.workspaceId,
      instagramAccountId: account.id,
      mediaType,
      mediaUrl,
      hostedMediaId,
      coverUrl: cover.coverUrl,
      hostedCoverId: cover.hostedCoverId,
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

export async function listScheduledPosts(workspaceId: string) {
  return prisma.scheduledPost.findMany({
    where: { workspaceId },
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

export async function publishDueScheduledPosts(limit = 5) {
  const due = await prisma.scheduledPost.findMany({
    where: {
      status: { in: ["SCHEDULED", "PUBLISHING"] },
      scheduledAt: { lte: new Date() },
    },
    orderBy: { scheduledAt: "asc" },
    take: limit,
    include: { instagramAccount: true },
  });

  const results = [];
  for (const post of due) {
    const claimed = await prisma.scheduledPost.updateMany({
      where: {
        id: post.id,
        status: { in: ["SCHEDULED", "PUBLISHING"] },
      },
      data: { status: "PUBLISHING", error: null },
    });
    if (claimed.count === 0) continue;

    try {
      const result = post.containerId
        ? await finishInstagramPublish({
            account: post.instagramAccount,
            containerId: post.containerId,
          })
        : await publishInstagramMedia({
            account: post.instagramAccount,
            mediaType: post.mediaType === "IMAGE" ? "IMAGE" : "REELS",
            mediaUrl: post.mediaUrl,
            caption: post.caption ?? undefined,
            coverUrl: post.coverUrl ?? undefined,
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
      const message = err instanceof Error ? err.message : "Publish failed";
      await prisma.scheduledPost.update({
        where: { id: post.id },
        data: { status: "FAILED", error: message },
      });
      results.push({ id: post.id, status: "failed", error: message });
    }
  }

  return results;
}
