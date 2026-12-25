import { describe, expect, it } from "vitest";
import { createAutomationSchema } from "../lib/campaigns/schema";

describe("createAutomationSchema", () => {
  it("accepts a next-reel campaign with a keyword", () => {
    const parsed = createAutomationSchema.parse({
      name: "Launch reel",
      dmMessage: "Here is the link",
      keywords: ["LINK"],
      pendingNextReel: true,
    });
    expect(parsed.pendingNextReel).toBe(true);
    expect(parsed.keywords).toEqual(["LINK"]);
  });

  it("requires a post target and a keyword rule", () => {
    expect(() =>
      createAutomationSchema.parse({
        name: "Launch reel",
        dmMessage: "Here is the link",
        keywords: ["LINK"],
      })
    ).toThrow();
  });
});
