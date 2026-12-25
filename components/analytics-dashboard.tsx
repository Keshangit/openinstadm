"use client";

import { useMemo, useState } from "react";
import {
  ChartLineUp,
  Fire,
  ImageSquare,
  MagnifyingGlass,
  TrendDown,
  Trophy,
} from "@phosphor-icons/react";
import AnalyticsTrendChart from "@/components/analytics-trend-chart";
import StatCard from "@/components/stat-card";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  buildPostAnalytics,
  mediaTypeLabel,
  type ScoredPost,
} from "@/lib/analytics/post-performance";
import type { OverviewPost } from "@/lib/server/overview";

type SortKey = "score" | "views" | "engagement" | "date";

function formatNumber(n: number | null): string {
  if (n === null) return "—";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString();
}

function formatRate(rate: number | null): string {
  if (rate === null) return "—";
  return `${(rate * 100).toFixed(1)}%`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function AnalyticsDashboard({ posts }: { posts: OverviewPost[] }) {
  const analytics = useMemo(() => buildPostAnalytics(posts), [posts]);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("score");
  const [selectedId, setSelectedId] = useState<string | null>(
    analytics.topPost?.id ?? null
  );

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = analytics.posts.filter((post) => {
      if (!needle) return true;
      return (
        (post.caption ?? "").toLowerCase().includes(needle) ||
        mediaTypeLabel(post.mediaType).toLowerCase().includes(needle)
      );
    });
    return [...filtered].sort((a, b) => {
      if (sort === "views") return (b.views ?? -1) - (a.views ?? -1);
      if (sort === "engagement") {
        return (b.engagementRate ?? -1) - (a.engagementRate ?? -1);
      }
      if (sort === "date") {
        return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
      }
      return b.score - a.score;
    });
  }, [analytics.posts, query, sort]);

  const selected =
    visible.find((post) => post.id === selectedId) ??
    analytics.posts.find((post) => post.id === selectedId) ??
    visible[0] ??
    null;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard
          label="Account score"
          value={analytics.averageScore}
          icon={<ChartLineUp weight="fill" className="size-4" />}
        />
        <StatCard
          label="Avg views"
          value={formatNumber(
            analytics.averageViews === null
              ? null
              : Math.round(analytics.averageViews)
          )}
          icon={<Trophy weight="fill" className="size-4" />}
        />
        <StatCard
          label="Avg engagement"
          value={formatRate(analytics.averageEngagementRate)}
          icon={<Fire weight="fill" className="size-4" />}
        />
        <StatCard
          label="Breakouts"
          value={analytics.breakoutCount}
          icon={<TrendDown weight="fill" className="size-4" />}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <AnalyticsTrendChart data={analytics.trend} />
        <Card>
          <CardHeader>
            <CardTitle>Format performance</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {analytics.formats.length === 0 ? (
              <p className="text-sm text-muted-foreground">No posts yet</p>
            ) : (
              analytics.formats.map((format) => (
                <div
                  key={format.mediaType}
                  className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2"
                >
                  <div>
                    <p className="text-sm font-medium">{format.label}</p>
                    <p className="text-xs text-muted-foreground">
                      {format.posts} post{format.posts === 1 ? "" : "s"}
                    </p>
                  </div>
                  <div className="text-right text-sm tabular-nums">
                    <p>{formatNumber(format.avgViews === null ? null : Math.round(format.avgViews))} avg views</p>
                    <p className="text-xs text-muted-foreground">
                      {formatRate(format.avgEngagementRate)} engagement
                    </p>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(20rem,0.8fr)]">
        <Card>
          <CardHeader className="gap-3">
            <CardTitle>Post leaderboard</CardTitle>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <MagnifyingGlass className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search captions"
                  className="pl-8"
                />
              </div>
              <Select value={sort} onValueChange={(value) => value && setSort(value as SortKey)}>
                <SelectTrigger className="w-full sm:w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="score">Score</SelectItem>
                  <SelectItem value="views">Views</SelectItem>
                  <SelectItem value="engagement">Engagement</SelectItem>
                  <SelectItem value="date">Newest</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent>
            {visible.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                No posts match this filter
              </p>
            ) : (
              <div className="divide-y divide-border">
                {visible.map((post) => (
                  <button
                    key={post.id}
                    type="button"
                    onClick={() => setSelectedId(post.id)}
                    className={`flex w-full items-center gap-3 py-3 text-left transition-colors hover:bg-muted/40 ${
                      selected?.id === post.id ? "bg-muted/50" : ""
                    }`}
                  >
                    <span className="w-8 shrink-0 text-center text-sm font-semibold tabular-nums text-muted-foreground">
                      {post.rank}
                    </span>
                    <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted">
                      {post.thumbnailUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={post.thumbnailUrl}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="size-full object-cover"
                        />
                      ) : (
                        <ImageSquare className="size-4 text-muted-foreground" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {post.caption || "Untitled post"}
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-1.5">
                        <Badge variant="muted">{mediaTypeLabel(post.mediaType)}</Badge>
                        {post.outlier === "breakout" && (
                          <Badge variant="success">Breakout</Badge>
                        )}
                        {post.outlier === "under" && (
                          <Badge variant="warning">Under</Badge>
                        )}
                      </span>
                    </span>
                    <span className="hidden text-right sm:block">
                      <span className="block text-sm font-semibold tabular-nums">
                        {post.score}
                      </span>
                      <span className="text-xs text-muted-foreground">score</span>
                    </span>
                    <span className="w-16 text-right text-sm tabular-nums text-muted-foreground">
                      {formatNumber(post.views)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <PostDetail post={selected} medianViews={analytics.medianViews} />
      </div>
    </div>
  );
}

function PostDetail({
  post,
  medianViews,
}: {
  post: ScoredPost | null;
  medianViews: number | null;
}) {
  if (!post) {
    return (
      <Card>
        <CardContent className="py-16 text-center text-sm text-muted-foreground">
          Select a post to see its lifetime numbers
        </CardContent>
      </Card>
    );
  }

  const metrics = [
    { label: "Views", value: formatNumber(post.views) },
    { label: "Reach", value: formatNumber(post.reach) },
    { label: "Likes", value: formatNumber(post.likes) },
    { label: "Comments", value: formatNumber(post.comments) },
    { label: "Saved", value: formatNumber(post.saved) },
    { label: "Shares", value: formatNumber(post.shares) },
    { label: "Engagement", value: formatRate(post.engagementRate) },
    {
      label: "Vs median",
      value: post.vsMedian === null ? "—" : `${post.vsMedian.toFixed(1)}x`,
    },
  ];

  return (
    <Card className="h-fit xl:sticky xl:top-20">
      <CardHeader>
        <CardTitle>Lifetime post report</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="overflow-hidden rounded-xl bg-muted">
          {post.thumbnailUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={post.thumbnailUrl}
              alt=""
              referrerPolicy="no-referrer"
              className="aspect-4/5 w-full object-cover"
            />
          ) : (
            <div className="flex aspect-4/5 items-center justify-center text-muted-foreground">
              <ImageSquare className="size-8" />
            </div>
          )}
        </div>
        <div>
          <p className="text-sm font-medium">{post.caption || "Untitled post"}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {mediaTypeLabel(post.mediaType)} · {formatDate(post.timestamp)}
          </p>
        </div>
        <div className="flex items-end justify-between">
          <div>
            <p className="text-3xl font-semibold tabular-nums">{post.score}</p>
            <p className="text-xs text-muted-foreground">Performance score</p>
          </div>
          <Badge variant="outline">Rank #{post.rank}</Badge>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {metrics.map((metric) => (
            <div key={metric.label} className="rounded-lg border border-border px-3 py-2">
              <p className="text-xs text-muted-foreground">{metric.label}</p>
              <p className="text-sm font-semibold tabular-nums">{metric.value}</p>
            </div>
          ))}
        </div>
        {medianViews !== null && (
          <p className="text-xs text-muted-foreground">
            Account median is {formatNumber(Math.round(medianViews))} views.
            Score compares this post with others of the same format.
          </p>
        )}
        {post.permalink && (
          <a
            href={post.permalink}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex text-sm font-medium text-primary hover:underline"
          >
            Open on Instagram
          </a>
        )}
      </CardContent>
    </Card>
  );
}
