import { describe, expect, it } from "vitest";
import { toContentScriptView } from "../lib/scripts/content-scripts";

describe("toContentScriptView", () => {
  it("exposes the planning fields used by the scripts page", () => {
    expect(
      toContentScriptView({
        id: "script_1",
        workspaceId: "ws",
        instagramAccountId: "ig",
        title: "SaaS metrics reel",
        sourceScript: "Original hook.",
        script: "Here is the hook.",
        caption: "Save this.",
        mediaId: null,
        permalink: null,
        plannedDate: "2026-12-30",
        plannedTime: "18:30",
        hostedMediaId: "media_1",
        hostedCoverId: "cover_1",
        createdAt: new Date("2026-12-29T00:00:00.000Z"),
        updatedAt: new Date("2026-12-29T01:00:00.000Z"),
      })
    ).toMatchObject({
      title: "SaaS metrics reel",
      sourceScript: "Original hook.",
      plannedDate: "2026-12-30",
      plannedTime: "18:30",
      hostedCoverId: "cover_1",
    });
  });
});
