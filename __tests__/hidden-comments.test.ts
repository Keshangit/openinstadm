import { describe, expect, it } from "vitest";
import { HIDDEN_COMMENTS_ERROR } from "../lib/polling/comment-reconciler";

describe("hidden Instagram comments", () => {
  it("explains the Development mode comment block", () => {
    expect(HIDDEN_COMMENTS_ERROR).toContain("Development");
    expect(HIDDEN_COMMENTS_ERROR).toContain("Live");
  });
});
