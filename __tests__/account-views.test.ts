import { describe, expect, it } from "vitest";
import { buildAccountDailyViewsFromMedia } from "../lib/analytics/account-views";

describe("buildAccountDailyViewsFromMedia", () => {
  it("counts views gained each day instead of publish-day lifetime totals", () => {
    const publishedOn = new Map([
      ["old", "2026-10-12"],
      ["new", "2026-12-24"],
    ]);

    expect(
      buildAccountDailyViewsFromMedia(
        [
          { mediaId: "old", date: "2026-12-23", views: 1000 },
          { mediaId: "old", date: "2026-12-24", views: 1080 },
          { mediaId: "old", date: "2026-12-25", views: 1110 },
          { mediaId: "new", date: "2026-12-24", views: 200 },
          { mediaId: "new", date: "2026-12-25", views: 260 },
        ],
        publishedOn
      )
    ).toEqual([
      { date: "2026-12-24", label: "Dec 24", views: 280 },
      { date: "2026-12-25", label: "Dec 25", views: 90 },
    ]);
  });
});
