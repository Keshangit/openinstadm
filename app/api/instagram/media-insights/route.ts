import { NextRequest, NextResponse } from "next/server";
import { getCurrentWorkspaceId } from "@/lib/workspace-access";
import { getWorkspaceInstagramAccount } from "@/lib/instagram-accounts";
import {
  getMediaDetails,
  getMediaInsights,
  PermissionError,
} from "@/lib/meta/client";
import { decryptToken } from "@/lib/meta/oauth";
import {
  buildRetentionCurve,
  getMediaEngagementHistory,
  getMediaViewHistory,
  normalizeSkipRate,
  recordMediaHookSnapshot,
} from "@/lib/analytics/media-history";

export const maxDuration = 30;

function isReel(mediaType: string | null): boolean {
  return mediaType === "REELS" || mediaType === "VIDEO";
}

export async function GET(request: NextRequest) {
  const workspaceId = await getCurrentWorkspaceId();
  if (!workspaceId) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  const mediaId = request.nextUrl.searchParams.get("mediaId");
  const mediaType = request.nextUrl.searchParams.get("mediaType");
  if (!mediaId) {
    return NextResponse.json(
      { success: false, error: "mediaId is required" },
      { status: 400 }
    );
  }

  const account = await getWorkspaceInstagramAccount(
    workspaceId,
    request.nextUrl.searchParams.get("instagramAccountId")
  );
  if (!account) {
    return NextResponse.json(
      { success: false, error: "Instagram account not connected" },
      { status: 400 }
    );
  }

  const accessToken = decryptToken(account.accessToken);
  const metrics = isReel(mediaType)
    ? [
        "views",
        "reach",
        "saved",
        "shares",
        "total_interactions",
        "reels_skip_rate",
        "ig_reels_avg_watch_time",
        "ig_reels_video_view_total_time",
      ]
    : ["views", "reach", "saved", "shares", "total_interactions"];

  let insights: Awaited<ReturnType<typeof getMediaInsights>> | null = null;
  let insightsError: string | null = null;
  try {
    insights = await getMediaInsights(accessToken, mediaId, metrics);
  } catch (err) {
    if (isReel(mediaType)) {
      try {
        insights = await getMediaInsights(accessToken, mediaId, [
          "views",
          "reach",
          "reels_skip_rate",
          "ig_reels_avg_watch_time",
          "ig_reels_video_view_total_time",
        ]);
      } catch (fallbackErr) {
        insightsError =
          fallbackErr instanceof Error
            ? fallbackErr.message
            : "Insights unavailable";
      }
    } else {
      insightsError =
        err instanceof PermissionError
          ? "Insights permission missing"
          : err instanceof Error
            ? err.message
            : "Insights unavailable";
    }
  }

  const skipRate = normalizeSkipRate(insights?.reels_skip_rate ?? null);
  const avgWatchTimeMs = insights?.ig_reels_avg_watch_time ?? null;
  const totalWatchTimeMs = insights?.ig_reels_video_view_total_time ?? null;
  const views = insights?.views ?? null;
  const reach = insights?.reach ?? null;

  let mediaUrl: string | null = null;
  let likes = insights?.likes ?? null;
  let comments = insights?.comments ?? null;
  try {
    const media = await getMediaDetails(accessToken, mediaId);
    mediaUrl = media.media_url ?? null;
    likes = media.like_count ?? likes;
    comments = media.comments_count ?? comments;
  } catch (err) {
    console.warn(
      "[Media Insights] Media details unavailable:",
      err instanceof Error ? err.message : err
    );
  }

  const saved = insights?.saved ?? null;
  const shares = insights?.shares ?? null;
  const interactions =
    insights?.total_interactions ??
    (likes === null && comments === null && saved === null && shares === null
      ? null
      : (likes ?? 0) + (comments ?? 0) + (saved ?? 0) + (shares ?? 0));

  try {
    await recordMediaHookSnapshot({
      instagramAccountId: account.id,
      mediaId,
      views,
      reach,
      skipRate,
      avgWatchTimeMs:
        avgWatchTimeMs === null ? null : Math.round(avgWatchTimeMs),
      likes,
      comments,
      saved,
      shares,
      interactions,
    });
  } catch (err) {
    console.warn(
      "[Media Insights] Snapshot skipped:",
      err instanceof Error ? err.message : err
    );
  }

  const [history, engagementHistory] = await Promise.all([
    getMediaViewHistory(account.id, mediaId),
    getMediaEngagementHistory(account.id, mediaId),
  ]);

  return NextResponse.json({
    success: true,
    data: {
      mediaId,
      views,
      reach,
      skipRate,
      hookHoldRate: skipRate === null ? null : Math.max(0, 1 - skipRate),
      avgWatchTimeMs,
      totalWatchTimeMs,
      mediaUrl,
      history,
      engagementHistory,
      retention: buildRetentionCurve(skipRate),
      avgWatchSeconds:
        avgWatchTimeMs === null ? null : Number((avgWatchTimeMs / 1000).toFixed(1)),
      insightsError,
    },
  });
}
