"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  MediaViewPoint,
  MediaWatchPoint,
} from "@/lib/analytics/media-history";

function formatCompact(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString();
}

function formatWatchSeconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}

function ViewsTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: MediaViewPoint }>;
}) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded border border-border bg-muted px-3 py-2 text-xs shadow-lg">
      <p className="font-semibold text-foreground">{point.date}</p>
      <p className="mt-0.5 text-muted-foreground">
        {point.views.toLocaleString()} lifetime views
      </p>
      <p className="text-muted-foreground">
        {point.gained.toLocaleString()} new that day
      </p>
    </div>
  );
}

function WatchTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: MediaWatchPoint }>;
}) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded border border-border bg-muted px-3 py-2 text-xs shadow-lg">
      <p className="font-semibold text-foreground">{point.date}</p>
      <p className="mt-0.5 text-muted-foreground">
        {formatWatchSeconds(point.avgWatchTimeMs)} average watch time
      </p>
    </div>
  );
}

export function AnalyticsViewsChart({ data }: { data: MediaViewPoint[] }) {
  if (data.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        View history starts after the first analytics refresh.
      </p>
    );
  }

  return (
    <div className="h-52">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="var(--color-muted)" vertical={false} />
          <XAxis
            dataKey="date"
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--color-muted-foreground)", fontSize: 11 }}
          />
          <YAxis
            tickFormatter={formatCompact}
            tickLine={false}
            axisLine={false}
            width={40}
            tick={{ fill: "var(--color-muted-foreground)", fontSize: 11 }}
          />
          <Tooltip content={<ViewsTooltip />} />
          <Line
            type="monotone"
            dataKey="views"
            stroke="var(--color-primary)"
            strokeWidth={2}
            dot={{ r: 3 }}
            activeDot={{ r: 5 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function AnalyticsWatchChart({ data }: { data: MediaWatchPoint[] }) {
  if (data.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        Watch-time history starts after this reel is opened or analytics refreshes.
      </p>
    );
  }

  return (
    <div className="h-52">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="var(--color-muted)" vertical={false} />
          <XAxis
            dataKey="date"
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--color-muted-foreground)", fontSize: 11 }}
          />
          <YAxis
            tickFormatter={(value: number) => formatWatchSeconds(value)}
            tickLine={false}
            axisLine={false}
            width={44}
            tick={{ fill: "var(--color-muted-foreground)", fontSize: 11 }}
          />
          <Tooltip content={<WatchTooltip />} />
          <Line
            type="monotone"
            dataKey="avgWatchTimeMs"
            stroke="var(--color-primary)"
            strokeWidth={2}
            dot={{ r: 3 }}
            activeDot={{ r: 5 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
