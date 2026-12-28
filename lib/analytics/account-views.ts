import { prisma } from "@/lib/db/client";
import { decryptToken } from "@/lib/meta/oauth";
import {
  getAccountViewsSeries,
  PermissionError,
} from "@/lib/meta/client";
import type { InstagramAccount } from "@/app/generated/prisma/client";
import type { OverviewPost } from "@/lib/server/overview";

export interface DailyViewPoint {
  date: string;
  label: string;
  views: number;
}

function utcDateOnly(date = new Date()): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function dayLabel(date: string): string {
  return new Date(`${date}T00:00:00.000Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function toPoint(date: string, views: number): DailyViewPoint {
  return { date, label: dayLabel(date), views };
}

/**
 * Turn per-media lifetime snapshots into account views gained each day.
 * The first reading for an older post is a baseline, not that day's views.
 */
export function buildAccountDailyViewsFromMedia(
  rows: Array<{ mediaId: string; date: Date | string; views: number | null }>,
  publishedOn: Map<string, string>
): DailyViewPoint[] {
  const byMedia = new Map<string, Array<{ date: string; views: number }>>();
  for (const row of rows) {
    if (row.views === null) continue;
    const date = typeof row.date === "string" ? row.date.slice(0, 10) : isoDate(row.date);
    const list = byMedia.get(row.mediaId) ?? [];
    list.push({ date, views: row.views });
    byMedia.set(row.mediaId, list);
  }

  const gainedByDate = new Map<string, number>();
  for (const [mediaId, points] of byMedia) {
    const ordered = [...points].sort((a, b) => a.date.localeCompare(b.date));
    for (let index = 0; index < ordered.length; index++) {
      const point = ordered[index];
      let gained = 0;
      if (index === 0) {
        const published = publishedOn.get(mediaId);
        if (published && published <= point.date && published >= previousDay(point.date)) {
          gained = point.views;
        }
      } else {
        gained = Math.max(0, point.views - ordered[index - 1].views);
      }
      if (gained > 0 || index > 0) {
        gainedByDate.set(point.date, (gainedByDate.get(point.date) ?? 0) + gained);
      }
    }
  }

  return [...gainedByDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, views]) => toPoint(date, views));
}

function previousDay(date: string): string {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() - 1);
  return isoDate(value);
}

export async function getStoredAccountDailyViews(
  instagramAccountId: string
): Promise<DailyViewPoint[]> {
  const rows = await prisma.accountViewSnapshot.findMany({
    where: { instagramAccountId },
    orderBy: { date: "asc" },
    select: { date: true, views: true },
  });
  return rows.map((row) => toPoint(isoDate(row.date), row.views));
}

async function recordAccountViews(
  instagramAccountId: string,
  points: Array<{ date: string; views: number }>
): Promise<void> {
  await Promise.all(
    points.map((point) => {
      const date = utcDateOnly(new Date(`${point.date}T00:00:00.000Z`));
      return prisma.accountViewSnapshot.upsert({
        where: {
          instagramAccountId_date: { instagramAccountId, date },
        },
        create: { instagramAccountId, date, views: point.views },
        update: { views: point.views },
      });
    })
  );
}

export async function loadAccountDailyViews(params: {
  account: Pick<InstagramAccount, "id" | "instagramId" | "accessToken">;
  posts: OverviewPost[];
}): Promise<DailyViewPoint[]> {
  try {
    const series = await getAccountViewsSeries(
      decryptToken(params.account.accessToken),
      params.account.instagramId
    );
    if (series?.length) {
      await recordAccountViews(params.account.id, series);
    }
  } catch (err) {
    if (!(err instanceof PermissionError)) {
      console.warn(
        "[Analytics] Account daily views refresh skipped:",
        err instanceof Error ? err.message : err
      );
    }
  }

  const stored = await getStoredAccountDailyViews(params.account.id);
  if (stored.length) return stored;

  const snapshots = await prisma.mediaInsightSnapshot.findMany({
    where: { instagramAccountId: params.account.id },
    select: { mediaId: true, date: true, views: true },
  });
  const publishedOn = new Map(
    params.posts.map((post) => [post.id, post.timestamp.slice(0, 10)])
  );
  return buildAccountDailyViewsFromMedia(snapshots, publishedOn);
}
