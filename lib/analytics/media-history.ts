import { prisma } from "@/lib/db/client";
import type { OverviewPost } from "@/lib/server/overview";

export interface MediaViewPoint {
  date: string;
  views: number;
  gained: number;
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

export async function recordMediaViewSnapshots(
  instagramAccountId: string,
  posts: Array<Pick<OverviewPost, "id" | "views" | "reach">>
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
        },
        update: {
          views: post.views,
          reach: post.reach,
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
    },
    update: {
      views: params.views,
      reach: params.reach,
      skipRate: params.skipRate,
      avgWatchTimeMs: params.avgWatchTimeMs,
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
