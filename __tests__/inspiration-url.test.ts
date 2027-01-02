import { describe, expect, it } from "vitest";
import { parseInspirationReelUrl } from "../lib/scripts/inspiration-url";

describe("parseInspirationReelUrl", () => {
  it("keeps the reel shortcode and drops tracking query params", () => {
    expect(
      parseInspirationReelUrl(
        "https://www.instagram.com/reel/DhJ8z7rt387/?igsh=abc"
      )
    ).toEqual({
      shortcode: "DhJ8z7rt387",
      url: "https://www.instagram.com/reel/DhJ8z7rt387/",
    });
  });

  it("accepts a username reel path", () => {
    expect(
      parseInspirationReelUrl("https://www.instagram.com/loomodcreation/reel/DhJ8z7rt387/")
    ).toEqual({
      shortcode: "DhJ8z7rt387",
      url: "https://www.instagram.com/reel/DhJ8z7rt387/",
    });
  });

  it("rejects a non-Instagram URL", () => {
    expect(() => parseInspirationReelUrl("https://example.com/reel/abc")).toThrow(
      "Instagram"
    );
  });
});
