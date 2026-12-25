import { describe, expect, it } from "vitest";
import { buildPostAnalytics } from "../lib/analytics/post-performance";
import type { OverviewPost } from "../lib/server/overview";

function post(partial: Partial<OverviewPost> & Pick<OverviewPost, "id">): OverviewPost {
  return {
    caption: partial.caption ?? partial.id,
    permalink: null,
    thumbnailUrl: null,
    mediaType: "REELS",
    timestamp: "2026-12-01T12:00:00.000Z",
    views: 100,
    reach: 80,
    likes: 10,
    comments: 2,
    saved: 1,
    shares: 1,
    ...partial,
  };
}

describe("buildPostAnalytics", () => {
  it("ranks a breakout reel above a quiet one and scores both", () => {
    const analytics = buildPostAnalytics([
      post({ id: "quiet", views: 100, reach: 80, likes: 4, comments: 1, saved: 0, shares: 0 }),
      post({ id: "hit", views: 400, reach: 300, likes: 40, comments: 8, saved: 6, shares: 4 }),
      post({ id: "mid", views: 180, reach: 140, likes: 12, comments: 2, saved: 1, shares: 1 }),
    ]);

    expect(analytics.posts[0]?.id).toBe("hit");
    expect(analytics.posts[0]?.rank).toBe(1);
    expect(analytics.posts[0]?.outlier).toBe("breakout");
    expect(analytics.topPost?.id).toBe("hit");
    expect(analytics.breakoutCount).toBe(1);
    expect(analytics.posts[0]!.score).toBeGreaterThan(analytics.posts[2]!.score);
  });

  it("groups lifetime totals by publish week and format", () => {
    const analytics = buildPostAnalytics([
      post({
        id: "reel",
        mediaType: "REELS",
        timestamp: "2026-12-01T12:00:00.000Z",
        views: 200,
      }),
      post({
        id: "photo",
        mediaType: "IMAGE",
        timestamp: "2026-12-08T12:00:00.000Z",
        views: 50,
        reach: 40,
      }),
    ]);

    expect(analytics.trend).toHaveLength(2);
    expect(analytics.trend[0]?.views).toBe(200);
    expect(analytics.formats[0]?.mediaType).toBe("REELS");
    expect(analytics.formats[1]?.label).toBe("Photos");
  });
});
