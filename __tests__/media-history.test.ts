import { describe, expect, it } from "vitest";
import {
  buildEngagementHistory,
  buildRetentionCurve,
  buildViewHistory,
  buildWatchHistory,
  normalizeSkipRate,
} from "../lib/analytics/media-history";

describe("normalizeSkipRate", () => {
  it("keeps ratios and converts percentages", () => {
    expect(normalizeSkipRate(0.42)).toBe(0.42);
    expect(normalizeSkipRate(42)).toBe(0.42);
    expect(normalizeSkipRate(null)).toBeNull();
  });
});

describe("buildViewHistory", () => {
  it("turns lifetime totals into daily gains", () => {
    expect(
      buildViewHistory([
        { date: "2026-12-23", views: 100 },
        { date: "2026-12-24", views: 180 },
        { date: "2026-12-25", views: 210 },
      ])
    ).toEqual([
      { date: "2026-12-23", views: 100, gained: 100 },
      { date: "2026-12-24", views: 180, gained: 80 },
      { date: "2026-12-25", views: 210, gained: 30 },
    ]);
  });
});

describe("buildRetentionCurve", () => {
  it("plots the official 3-second hold as remaining viewers", () => {
    expect(buildRetentionCurve(0.4)).toEqual([
      { second: 0, label: "0s", viewersPct: 100 },
      { second: 3, label: "3s", viewersPct: 60 },
    ]);
    expect(buildRetentionCurve(null)).toEqual([]);
  });
});

describe("buildEngagementHistory", () => {
  it("computes engagement against reach when available", () => {
    expect(
      buildEngagementHistory([
        { date: "2026-12-24", interactions: 20, reach: 100, views: 150 },
        { date: "2026-12-25", interactions: null, reach: 120, views: 180 },
        { date: "2026-12-26", interactions: 30, reach: null, views: 200 },
      ])
    ).toEqual([
      {
        date: "2026-12-24",
        interactions: 20,
        engagementRate: 0.2,
      },
      {
        date: "2026-12-26",
        interactions: 30,
        engagementRate: 0.15,
      },
    ]);
  });
});

describe("buildWatchHistory", () => {
  it("keeps only days with a recorded average watch time", () => {
    expect(
      buildWatchHistory([
        { date: "2026-12-24", avgWatchTimeMs: 4200 },
        { date: "2026-12-25", avgWatchTimeMs: null },
        { date: "2026-12-26", avgWatchTimeMs: 5100 },
      ])
    ).toEqual([
      { date: "2026-12-24", avgWatchTimeMs: 4200 },
      { date: "2026-12-26", avgWatchTimeMs: 5100 },
    ]);
  });
});
