import type { OverviewPost } from "@/lib/server/overview";

export type PostOutlier = "breakout" | "under" | null;

export interface ScoredPost extends OverviewPost {
  interactions: number;
  engagementRate: number | null;
  score: number;
  vsMedian: number | null;
  outlier: PostOutlier;
  rank: number;
}

export interface FormatBreakdown {
  mediaType: string;
  label: string;
  posts: number;
  views: number;
  avgViews: number | null;
  avgEngagementRate: number | null;
}

export interface TrendPoint {
  week: string;
  label: string;
  posts: number;
  views: number;
  reach: number;
  interactions: number;
}

export interface PostAnalytics {
  posts: ScoredPost[];
  averageScore: number;
  averageViews: number | null;
  averageEngagementRate: number | null;
  medianViews: number | null;
  breakoutCount: number;
  underCount: number;
  topPost: ScoredPost | null;
  formats: FormatBreakdown[];
  trend: TrendPoint[];
}

const MEDIA_TYPE_LABELS: Record<string, string> = {
  REELS: "Reels",
  VIDEO: "Videos",
  IMAGE: "Photos",
  CAROUSEL_ALBUM: "Carousels",
  CAROUSEL: "Carousels",
};

export function mediaTypeLabel(mediaType: string): string {
  return MEDIA_TYPE_LABELS[mediaType] ?? mediaType;
}

export function postInteractions(post: OverviewPost): number {
  return post.likes + post.comments + (post.saved ?? 0) + (post.shares ?? 0);
}

export function postEngagementRate(post: OverviewPost): number | null {
  const interactions = postInteractions(post);
  const denominator = post.reach ?? post.views;
  if (denominator && denominator > 0) return interactions / denominator;
  return null;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

function percentileRank(value: number, values: number[]): number {
  if (values.length <= 1) return 50;
  const below = values.filter((item) => item < value).length;
  const equal = values.filter((item) => item === value).length;
  return ((below + (equal - 1) / 2) / (values.length - 1)) * 100;
}

function weekStart(iso: string): string {
  const date = new Date(iso);
  const day = date.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  date.setUTCDate(date.getUTCDate() + diff);
  return date.toISOString().slice(0, 10);
}

function weekLabel(week: string): string {
  const date = new Date(`${week}T00:00:00.000Z`);
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function buildPostAnalytics(posts: OverviewPost[]): PostAnalytics {
  const viewsByType = new Map<string, number[]>();
  const engagementByType = new Map<string, number[]>();

  for (const post of posts) {
    if (post.views !== null) {
      const list = viewsByType.get(post.mediaType) ?? [];
      list.push(post.views);
      viewsByType.set(post.mediaType, list);
    }
    const rate = postEngagementRate(post);
    if (rate !== null) {
      const list = engagementByType.get(post.mediaType) ?? [];
      list.push(rate);
      engagementByType.set(post.mediaType, list);
    }
  }

  const allViews = posts
    .map((post) => post.views)
    .filter((value): value is number => value !== null);
  const accountMedianViews = median(allViews);

  const scored = posts.map((post) => {
    const interactions = postInteractions(post);
    const engagementRate = postEngagementRate(post);
    const typeViews = viewsByType.get(post.mediaType) ?? [];
    const typeEngagement = engagementByType.get(post.mediaType) ?? [];
    const viewsScore =
      post.views !== null && typeViews.length > 0
        ? percentileRank(post.views, typeViews)
        : null;
    const engagementScore =
      engagementRate !== null && typeEngagement.length > 0
        ? percentileRank(engagementRate, typeEngagement)
        : null;

    let score = 50;
    if (viewsScore !== null && engagementScore !== null) {
      score = Math.round(viewsScore * 0.6 + engagementScore * 0.4);
    } else if (viewsScore !== null) {
      score = Math.round(viewsScore);
    } else if (engagementScore !== null) {
      score = Math.round(engagementScore);
    }

    const typeMedian = median(typeViews) ?? accountMedianViews;
    const vsMedian =
      post.views !== null && typeMedian && typeMedian > 0
        ? post.views / typeMedian
        : null;

    let outlier: PostOutlier = null;
    if (vsMedian !== null) {
      if (vsMedian >= 1.5) outlier = "breakout";
      else if (vsMedian <= 0.5) outlier = "under";
    }

    return {
      ...post,
      interactions,
      engagementRate,
      score,
      vsMedian,
      outlier,
      rank: 0,
    };
  });

  scored.sort((a, b) => b.score - a.score || (b.views ?? 0) - (a.views ?? 0));
  scored.forEach((post, index) => {
    post.rank = index + 1;
  });

  const engagementRates = scored
    .map((post) => post.engagementRate)
    .filter((value): value is number => value !== null);

  const formatMap = new Map<string, OverviewPost[]>();
  for (const post of posts) {
    const list = formatMap.get(post.mediaType) ?? [];
    list.push(post);
    formatMap.set(post.mediaType, list);
  }

  const formats: FormatBreakdown[] = [...formatMap.entries()]
    .map(([mediaType, items]) => {
      const views = items.reduce((sum, post) => sum + (post.views ?? 0), 0);
      const viewed = items.filter((post) => post.views !== null);
      const rates = items
        .map(postEngagementRate)
        .filter((value): value is number => value !== null);
      return {
        mediaType,
        label: mediaTypeLabel(mediaType),
        posts: items.length,
        views,
        avgViews: viewed.length ? views / viewed.length : null,
        avgEngagementRate: rates.length
          ? rates.reduce((sum, rate) => sum + rate, 0) / rates.length
          : null,
      };
    })
    .sort((a, b) => b.views - a.views || b.posts - a.posts);

  const trendMap = new Map<string, TrendPoint>();
  for (const post of posts) {
    const week = weekStart(post.timestamp);
    const point = trendMap.get(week) ?? {
      week,
      label: weekLabel(week),
      posts: 0,
      views: 0,
      reach: 0,
      interactions: 0,
    };
    point.posts += 1;
    point.views += post.views ?? 0;
    point.reach += post.reach ?? 0;
    point.interactions += postInteractions(post);
    trendMap.set(week, point);
  }

  const trend = [...trendMap.values()].sort((a, b) =>
    a.week.localeCompare(b.week)
  );

  return {
    posts: scored,
    averageScore: scored.length
      ? Math.round(scored.reduce((sum, post) => sum + post.score, 0) / scored.length)
      : 0,
    averageViews: allViews.length
      ? allViews.reduce((sum, value) => sum + value, 0) / allViews.length
      : null,
    averageEngagementRate: engagementRates.length
      ? engagementRates.reduce((sum, value) => sum + value, 0) /
        engagementRates.length
      : null,
    medianViews: accountMedianViews,
    breakoutCount: scored.filter((post) => post.outlier === "breakout").length,
    underCount: scored.filter((post) => post.outlier === "under").length,
    topPost: scored[0] ?? null,
    formats,
    trend,
  };
}
