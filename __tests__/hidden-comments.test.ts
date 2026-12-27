import { describe, expect, it } from "vitest";
import { HIDDEN_COMMENTS_ERROR } from "../lib/polling/comment-reconciler";

describe("hidden Instagram comments", () => {
  it("explains that comment reads need a published developer app", () => {
    expect(HIDDEN_COMMENTS_ERROR).toContain("own account");
    expect(HIDDEN_COMMENTS_ERROR).toContain("publish");
    expect(HIDDEN_COMMENTS_ERROR).toContain("second Instagram account");
  });
});
