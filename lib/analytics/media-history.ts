import { prisma } from "@/lib/db/client";
import type { OverviewPost } from "@/lib/server/overview";

export interface MediaViewPoint {
  date: string;
  views: number;
  gained: number;
}

export interface MediaWatchPoint {
  date: string;
  avgWatchTimeMs: number;
}

export interface MediaEngagementPoint {
  date: string;
  interactions: number;
  engagementRate: number | null;
}

export interface RetentionPoint {
  second: number;
  label: string;
  viewersPct: number;
}

function utcDateOnly(date = new Date()): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Normalize Instagram skip-rate values that may arrive as 0-1 or 0-100. */
export function normalizeSkipRate(value: number | null | undefined): number | null {
  if (value === null || value === undefined || Number.isNaN(value)) return null;
  if (value < 0) return null;
  return value > 1 ? value / 100 : value;
}

export function buildViewHistory(
  rows: Array<{ date: Date | string; views: number | null }>
): MediaViewPoint[] {
  const points = rows
    .filter((row) => row.views !== null)
    .map((row) => ({
      date: typeof row.date === "string" ? row.date.slice(0, 10) : isoDate(row.date),
      views: row.views as number,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  return points.map((point, index) => {
    const previous = index === 0 ? 0 : points[index - 1].views;
    return {
      date: point.date,
      views: point.views,
      gained: Math.max(0, point.views - previous),
    };
  });
}

export function buildEngagementHistory(
  rows: Array<{
    date: Date | string;
    interactions: number | null;
    reach: number | null;
    views: number | null;
  }>
): MediaEngagementPoint[] {
  return rows
    .filter((row) => row.interactions !== null)
    .map((row) => {
      const denominator = row.reach ?? row.views;
      return {
        date: typeof row.date === "string" ? row.date.slice(0, 10) : isoDate(row.date),
        interactions: row.interactions as number,
        engagementRate:
          denominator && denominator > 0
            ? (row.interactions as number) / denominator
            : null,
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Official Instagram Login insights do not include a second-by-second
 * retention curve. This uses the published 3-second skip rate to show the
 * only drop-off point the API actually reports.
 */
export function buildRetentionCurve(skipRate: number | null): RetentionPoint[] {
  if (skipRate === null) return [];
  const holdPct = Math.max(0, Math.min(100, (1 - skipRate) * 100));
  return [
    { second: 0, label: "0s", viewersPct: 100 },
    { second: 3, label: "3s", viewersPct: Number(holdPct.toFixed(1)) },
  ];
}

export function buildWatchHistory(
  rows: Array<{ date: Date | string; avgWatchTimeMs: number | null }>
): MediaWatchPoint[] {
  return rows
    .filter((row) => row.avgWatchTimeMs !== null)
    .map((row) => ({
      date: typeof row.date === "string" ? row.date.slice(0, 10) : isoDate(row.date),
      avgWatchTimeMs: row.avgWatchTimeMs as number,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export async function recordMediaViewSnapshots(
  instagramAccountId: string,
  posts: Array<
    Pick<OverviewPost, "id" | "views" | "reach" | "likes" | "comments" | "saved" | "shares"> & {
      avgWatchTimeMs?: number | null;
    }
  >
): Promise<void> {
  const date = utcDateOnly();
  await Promise.all(
    posts.map((post) =>
      prisma.mediaInsightSnapshot.upsert({
        where: {
          instagramAccountId_mediaId_date: {
            instagramAccountId,
            mediaId: post.id,
            date,
          },
        },
        create: {
          instagramAccountId,
          mediaId: post.id,
          date,
          views: post.views,
          reach: post.reach,
          avgWatchTimeMs: post.avgWatchTimeMs ?? null,
          likes: post.likes,
          comments: post.comments,
          saved: post.saved,
          shares: post.shares,
          interactions:
            post.likes + post.comments + (post.saved ?? 0) + (post.shares ?? 0),
        },
        update: {
          views: post.views,
          reach: post.reach,
          likes: post.likes,
          comments: post.comments,
          saved: post.saved,
          shares: post.shares,
          interactions:
            post.likes + post.comments + (post.saved ?? 0) + (post.shares ?? 0),
          ...(post.avgWatchTimeMs !== undefined
            ? { avgWatchTimeMs: post.avgWatchTimeMs }
            : {}),
        },
      })
    )
  );
}

export async function recordMediaHookSnapshot(params: {
  instagramAccountId: string;
  mediaId: string;
  views: number | null;
  reach: number | null;
  skipRate: number | null;
  avgWatchTimeMs: number | null;
  likes?: number | null;
  comments?: number | null;
  saved?: number | null;
  shares?: number | null;
  interactions?: number | null;
}): Promise<void> {
  const date = utcDateOnly();
  await prisma.mediaInsightSnapshot.upsert({
    where: {
      instagramAccountId_mediaId_date: {
        instagramAccountId: params.instagramAccountId,
        mediaId: params.mediaId,
        date,
      },
    },
    create: {
      instagramAccountId: params.instagramAccountId,
      mediaId: params.mediaId,
      date,
      views: params.views,
      reach: params.reach,
      skipRate: params.skipRate,
      avgWatchTimeMs: params.avgWatchTimeMs,
      likes: params.likes ?? null,
      comments: params.comments ?? null,
      saved: params.saved ?? null,
      shares: params.shares ?? null,
      interactions: params.interactions ?? null,
    },
    update: {
      views: params.views,
      reach: params.reach,
      skipRate: params.skipRate,
      avgWatchTimeMs: params.avgWatchTimeMs,
      ...(params.likes !== undefined ? { likes: params.likes } : {}),
      ...(params.comments !== undefined ? { comments: params.comments } : {}),
      ...(params.saved !== undefined ? { saved: params.saved } : {}),
      ...(params.shares !== undefined ? { shares: params.shares } : {}),
      ...(params.interactions !== undefined
        ? { interactions: params.interactions }
        : {}),
    },
  });
}

export async function getMediaViewHistory(
  instagramAccountId: string,
  mediaId: string
): Promise<MediaViewPoint[]> {
  const rows = await prisma.mediaInsightSnapshot.findMany({
    where: { instagramAccountId, mediaId },
    orderBy: { date: "asc" },
    select: { date: true, views: true },
  });
  return buildViewHistory(rows);
}

export async function getMediaEngagementHistory(
  instagramAccountId: string,
  mediaId: string
): Promise<MediaEngagementPoint[]> {
  const rows = await prisma.mediaInsightSnapshot.findMany({
    where: { instagramAccountId, mediaId },
    orderBy: { date: "asc" },
    select: {
      date: true,
      interactions: true,
      reach: true,
      views: true,
    },
  });
  return buildEngagementHistory(rows);
}

export async function getMediaWatchHistory(
  instagramAccountId: string,
  mediaId: string
): Promise<MediaWatchPoint[]> {
  const rows = await prisma.mediaInsightSnapshot.findMany({
    where: { instagramAccountId, mediaId },
    orderBy: { date: "asc" },
    select: { date: true, avgWatchTimeMs: true },
  });
  return buildWatchHistory(rows);
}
