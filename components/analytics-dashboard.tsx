"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ChartLineUp,
  Copy,
  Fire,
  ImageSquare,
  MagnifyingGlass,
  TrendDown,
  Trophy,
} from "@phosphor-icons/react";
import { gooeyToast } from "goey-toast";
import AnalyticsTrendChart from "@/components/analytics-trend-chart";
import ReelScriptsPanel from "@/components/reel-scripts-panel";
import {
  AnalyticsEngagementChart,
  AnalyticsRetentionChart,
  AnalyticsViewsChart,
} from "@/components/analytics-views-chart";
import StatCard from "@/components/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import type {
  MediaEngagementPoint,
  MediaViewPoint,
  RetentionPoint,
} from "@/lib/analytics/media-history";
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
import type { DailyViewPoint } from "@/lib/analytics/account-views";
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

export default function AnalyticsDashboard({
  posts,
  accountId,
  dailyViews,
}: {
  posts: OverviewPost[];
  accountId: string;
  dailyViews: DailyViewPoint[];
}) {
  const analytics = useMemo(() => buildPostAnalytics(posts), [posts]);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("score");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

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
    analytics.posts.find((post) => post.id === selectedId) ?? null;

  function openPost(postId: string) {
    setSelectedId(postId);
    setSheetOpen(true);
  }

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
        <AnalyticsTrendChart data={dailyViews} />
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

      <ReelScriptsPanel posts={analytics.posts} accountId={accountId} />

      <div>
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
                    onClick={() => openPost(post.id)}
                    className="flex w-full items-center gap-3 py-3 text-left transition-colors hover:bg-muted/40"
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
      </div>

      <PostDetailSheet
        key={selectedId ?? "none"}
        post={selected}
        accountId={accountId}
        medianViews={analytics.medianViews}
        open={sheetOpen}
        onOpenChange={setSheetOpen}
      />
    </div>
  );
}

interface ReelTranscriptView {
  mediaId: string;
  permalink: string | null;
  transcript: string | null;
  script: string | null;
  language: string | null;
  srt: string | null;
  wordCount: number | null;
  hasTranscript: boolean;
  truncated: boolean;
  errorMessage: string | null;
}

interface MediaInsightDetail {
  skipRate: number | null;
  hookHoldRate: number | null;
  avgWatchTimeMs: number | null;
  avgWatchSeconds: number | null;
  totalWatchTimeMs: number | null;
  mediaUrl: string | null;
  history: MediaViewPoint[];
  engagementHistory: MediaEngagementPoint[];
  retention: RetentionPoint[];
  insightsError: string | null;
}

function useVideoDuration(url: string | null): number | null {
  const [loaded, setLoaded] = useState<{ url: string; duration: number } | null>(
    null
  );

  useEffect(() => {
    if (!url) return;
    const video = document.createElement("video");
    video.preload = "metadata";
    video.src = url;
    const onLoaded = () => {
      if (Number.isFinite(video.duration) && video.duration > 0) {
        setLoaded({ url, duration: Number(video.duration.toFixed(1)) });
      }
    };
    video.addEventListener("loadedmetadata", onLoaded);
    return () => {
      video.removeEventListener("loadedmetadata", onLoaded);
      video.src = "";
    };
  }, [url]);

  if (!url || loaded?.url !== url) return null;
  return loaded.duration;
}

function formatWatchTime(ms: number | null): string {
  if (ms === null) return "—";
  const seconds = ms / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const minutes = Math.floor(seconds / 60);
  const rest = Math.round(seconds % 60);
  return `${minutes}m ${rest}s`;
}

function PostDetailSheet({
  post,
  accountId,
  medianViews,
  open,
  onOpenChange,
}: {
  post: ScoredPost | null;
  accountId: string;
  medianViews: number | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [detail, setDetail] = useState<MediaInsightDetail | null>(null);
  const [transcript, setTranscript] = useState<ReelTranscriptView | null>(null);
  const [scriptDraft, setScriptDraft] = useState("");
  const [transcriptError, setTranscriptError] = useState<string | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [savingScript, setSavingScript] = useState(false);
  const loading = open && Boolean(post) && detail === null;
  const durationSeconds = useVideoDuration(detail?.mediaUrl ?? null);

  useEffect(() => {
    if (!open || !post) return;
    const controller = new AbortController();
    const params = new URLSearchParams({
      mediaId: post.id,
      mediaType: post.mediaType,
      instagramAccountId: accountId,
    });
    fetch(`/api/instagram/media-insights?${params}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok || !payload.success) {
          throw new Error(payload.error ?? "Could not load reel insights");
        }
        setDetail(payload.data as MediaInsightDetail);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setDetail({
          skipRate: null,
          hookHoldRate: null,
          avgWatchTimeMs: null,
          avgWatchSeconds: null,
          totalWatchTimeMs: null,
          mediaUrl: null,
          history: [],
          engagementHistory: [],
          retention: [],
          insightsError:
            error instanceof Error ? error.message : "Could not load reel insights",
        });
      })
    return () => controller.abort();
  }, [open, post, accountId]);

  useEffect(() => {
    if (!open || !post) return;
    const controller = new AbortController();
    const params = new URLSearchParams({
      mediaId: post.id,
      instagramAccountId: accountId,
    });
    fetch(`/api/instagram/transcripts?${params}`, { signal: controller.signal })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok || !payload.success) {
          throw new Error(payload.error ?? "Could not load transcript");
        }
        const row = (payload.data as ReelTranscriptView | null) ?? null;
        setTranscript(row);
        setScriptDraft(row?.script ?? row?.transcript ?? "");
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setTranscriptError(
          error instanceof Error ? error.message : "Could not load transcript"
        );
      });
    return () => controller.abort();
  }, [open, post, accountId]);

  async function extractTranscript(refresh = false) {
    if (!post) return;
    setExtracting(true);
    setTranscriptError(null);
    try {
      const response = await fetch("/api/instagram/transcripts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mediaId: post.id,
          instagramAccountId: accountId,
          permalink: post.permalink,
          refresh,
        }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.success) {
        throw new Error(payload.error ?? "Could not extract transcript");
      }
      const row = payload.data as ReelTranscriptView;
      setTranscript(row);
      setScriptDraft(row.script ?? row.transcript ?? "");
      gooeyToast.success(
        payload.data?.hasTranscript
          ? "Transcript ready"
          : payload.data?.errorMessage || "No speech found in this reel"
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Could not extract transcript";
      setTranscriptError(message);
      gooeyToast.error(message);
    } finally {
      setExtracting(false);
    }
  }

  if (!post) return null;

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

  const isReel = post.mediaType === "REELS" || post.mediaType === "VIDEO";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{isReel ? "Reel report" : "Post report"}</SheetTitle>
          <SheetDescription>
            Lifetime performance, views over time, where viewers left, and engagement.
          </SheetDescription>
        </SheetHeader>
        <div className="space-y-4 px-4 pb-6">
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
          {isReel && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium">Script</p>
                <div className="flex items-center gap-2">
                  {scriptDraft && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={async () => {
                        await navigator.clipboard.writeText(scriptDraft);
                        gooeyToast.success("Script copied");
                      }}
                    >
                      <Copy />
                      Copy
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    disabled={extracting}
                    onClick={() => extractTranscript(Boolean(transcript?.hasTranscript))}
                  >
                    {extracting
                      ? "Extracting…"
                      : transcript?.hasTranscript
                        ? "Refresh script"
                        : "Extract script"}
                  </Button>
                </div>
              </div>
              <Textarea
                value={scriptDraft}
                onChange={(event) => setScriptDraft(event.target.value)}
                placeholder="Extract the spoken script, then edit and save it for planning."
                className="min-h-36"
              />
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  {transcriptError ||
                    transcript?.errorMessage ||
                    "A typical reel costs about $0.006 to $0.02 to extract."}
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={savingScript}
                  onClick={async () => {
                    if (!post) return;
                    setSavingScript(true);
                    setTranscriptError(null);
                    try {
                      const response = await fetch("/api/instagram/transcripts", {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          mediaId: post.id,
                          instagramAccountId: accountId,
                          permalink: post.permalink,
                          script: scriptDraft,
                        }),
                      });
                      const payload = await response.json();
                      if (!response.ok || !payload.success) {
                        throw new Error(payload.error ?? "Could not save the script");
                      }
                      const row = payload.data as ReelTranscriptView;
                      setTranscript(row);
                      setScriptDraft(row.script ?? "");
                      gooeyToast.success("Script saved");
                    } catch (error) {
                      const message =
                        error instanceof Error ? error.message : "Could not save the script";
                      setTranscriptError(message);
                      gooeyToast.error(message);
                    } finally {
                      setSavingScript(false);
                    }
                  }}
                >
                  {savingScript ? "Saving…" : "Save script"}
                </Button>
              </div>
            </div>
          )}
          <div className="flex items-end justify-between">
            <div>
              <p className="text-3xl font-semibold tabular-nums">{post.score}</p>
              <p className="text-xs text-muted-foreground">Performance score</p>
            </div>
            <Badge variant="outline">Rank #{post.rank}</Badge>
          </div>

          {isReel && (
            <div className="space-y-2">
              <p className="text-sm font-medium">Hook performance</p>
              {loading ? (
                <div className="grid grid-cols-2 gap-2">
                  <Skeleton className="h-16" />
                  <Skeleton className="h-16" />
                  <Skeleton className="h-16" />
                  <Skeleton className="h-16" />
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Metric
                    label="3s hold rate"
                    value={formatRate(detail?.hookHoldRate ?? null)}
                  />
                  <Metric
                    label="3s skip rate"
                    value={formatRate(detail?.skipRate ?? null)}
                  />
                  <Metric
                    label="Avg watch time"
                    value={formatWatchTime(detail?.avgWatchTimeMs ?? null)}
                  />
                  <Metric
                    label="Total watch time"
                    value={formatWatchTime(detail?.totalWatchTimeMs ?? null)}
                  />
                  <Metric
                    label="Avg watched"
                    value={
                      durationSeconds && detail?.avgWatchSeconds
                        ? `${Math.min(
                            100,
                            (detail.avgWatchSeconds / durationSeconds) * 100
                          ).toFixed(0)}% of reel`
                        : "—"
                    }
                  />
                  <Metric
                    label="Reel length"
                    value={
                      durationSeconds === null
                        ? "—"
                        : `${durationSeconds.toFixed(1)}s`
                    }
                  />
                </div>
              )}
              <p className="text-xs text-muted-foreground">
                Hold rate is the share of first plays that stayed past the first
                3 seconds. Instagram estimates skip rate and does not publish a
                daily hook history.
              </p>
            </div>
          )}

          <div className="space-y-2">
            <p className="text-sm font-medium">Views over time</p>
            {loading ? (
              <Skeleton className="h-52 w-full" />
            ) : (
              <AnalyticsViewsChart data={detail?.history ?? []} />
            )}
            <p className="text-xs text-muted-foreground">
              The line shows lifetime views recorded each day, so you can see
              whether the reel is still climbing. History starts when analytics
              began recording.
            </p>
          </div>

          {isReel && (
            <div className="space-y-2">
              <p className="text-sm font-medium">Watch-time views %</p>
              {loading ? (
                <Skeleton className="h-52 w-full" />
              ) : (
                <AnalyticsRetentionChart
                  data={detail?.retention ?? []}
                  avgWatchSeconds={detail?.avgWatchSeconds ?? null}
                  durationSeconds={durationSeconds}
                />
              )}
              <p className="text-xs text-muted-foreground">
                The line shows the share of viewers still watching. Instagram
                reports the drop after the first 3 seconds. The dashed marker is
                where the average viewer left. The official API does not return
                a second-by-second retention curve.
              </p>
            </div>
          )}

          <div className="space-y-2">
            <p className="text-sm font-medium">Engagement over time</p>
            {loading ? (
              <Skeleton className="h-52 w-full" />
            ) : (
              <AnalyticsEngagementChart data={detail?.engagementHistory ?? []} />
            )}
            <p className="text-xs text-muted-foreground">
              Likes, comments, saves, and shares recorded each day. History
              starts when analytics began recording.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {metrics.map((metric) => (
              <Metric key={metric.label} label={metric.label} value={metric.value} />
            ))}
          </div>
          {medianViews !== null && (
            <p className="text-xs text-muted-foreground">
              Account median is {formatNumber(Math.round(medianViews))} views.
              Score compares this post with others of the same format.
            </p>
          )}
          {detail?.insightsError && (
            <p className="text-xs text-muted-foreground">{detail.insightsError}</p>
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
        </div>
      </SheetContent>
    </Sheet>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border px-3 py-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-sm font-semibold tabular-nums">{value}</p>
    </div>
  );
}
