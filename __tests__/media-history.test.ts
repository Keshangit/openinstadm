import { describe, expect, it } from "vitest";
import {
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
