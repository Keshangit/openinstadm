"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";
import type {
  MediaEngagementPoint,
  MediaViewPoint,
  RetentionPoint,
} from "@/lib/analytics/media-history";

function formatCompact(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString();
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

function RetentionTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: RetentionPoint }>;
}) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded border border-border bg-muted px-3 py-2 text-xs shadow-lg">
      <p className="font-semibold text-foreground">{point.label}</p>
      <p className="mt-0.5 text-muted-foreground">
        {point.viewersPct.toFixed(1)}% still watching
      </p>
    </div>
  );
}

function EngagementTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: MediaEngagementPoint }>;
}) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded border border-border bg-muted px-3 py-2 text-xs shadow-lg">
      <p className="font-semibold text-foreground">{point.date}</p>
      <p className="mt-0.5 text-muted-foreground">
        {point.interactions.toLocaleString()} interactions
      </p>
      {point.engagementRate !== null && (
        <p className="text-muted-foreground">
          {(point.engagementRate * 100).toFixed(1)}% engagement
        </p>
      )}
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

export function AnalyticsRetentionChart({
  data,
  avgWatchSeconds,
  durationSeconds,
}: {
  data: RetentionPoint[];
  avgWatchSeconds: number | null;
  durationSeconds: number | null;
}) {
  if (data.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        Instagram has not returned a skip rate for this reel yet.
      </p>
    );
  }

  const maxSecond = Math.max(
    3,
    durationSeconds ?? 0,
    avgWatchSeconds ?? 0
  );

  return (
    <div className="h-52">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="var(--color-muted)" vertical={false} />
          <XAxis
            dataKey="second"
            type="number"
            domain={[0, maxSecond]}
            tickFormatter={(value: number) => `${value}s`}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--color-muted-foreground)", fontSize: 11 }}
          />
          <YAxis
            domain={[0, 100]}
            tickFormatter={(value: number) => `${value}%`}
            tickLine={false}
            axisLine={false}
            width={40}
            tick={{ fill: "var(--color-muted-foreground)", fontSize: 11 }}
          />
          <Tooltip content={<RetentionTooltip />} />
          {avgWatchSeconds !== null && (
            <ReferenceLine
              x={avgWatchSeconds}
              stroke="var(--color-muted-foreground)"
              strokeDasharray="4 4"
              label={{
                value: `Avg exit ${avgWatchSeconds}s`,
                fill: "var(--color-muted-foreground)",
                fontSize: 11,
              }}
            />
          )}
          <Line
            type="linear"
            dataKey="viewersPct"
            stroke="var(--color-primary)"
            strokeWidth={2}
            dot={{ r: 4 }}
            activeDot={{ r: 5 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function AnalyticsEngagementChart({
  data,
}: {
  data: MediaEngagementPoint[];
}) {
  if (data.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        Engagement history starts after the first analytics refresh.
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
          <Tooltip content={<EngagementTooltip />} />
          <Line
            type="monotone"
            dataKey="interactions"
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
