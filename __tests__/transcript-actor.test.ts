import { describe, expect, it } from "vitest";
import {
  parseTranscriptActorItem,
  segmentsToSrt,
} from "../lib/apify/transcript-actor";

describe("parseTranscriptActorItem", () => {
  it("maps the apple_yang transcript fields", () => {
    const item = parseTranscriptActorItem({
      url: "https://www.instagram.com/reel/DhJ8z7rt387/",
      code: "DhJ8z7rt387",
      text: "Excuse me, miss.",
      segments: [{ start: 0.3, end: 1.16, text: "Excuse me, miss." }],
      errMsg: "",
    });
    expect(item.hasTranscript).toBe(true);
    expect(item.shortcode).toBe("DhJ8z7rt387");
    expect(item.transcript).toContain("Excuse me");
    expect(item.wordCount).toBe(3);
    expect(item.srt).toContain("00:00:00,300 --> 00:00:01,160");
  });

  it("surfaces an Actor error message", () => {
    expect(() =>
      parseTranscriptActorItem({
        errMsg: "Video is unavailable",
        text: "",
      })
    ).toThrow("Video is unavailable");
  });
});

describe("segmentsToSrt", () => {
  it("returns null when there are no segments", () => {
    expect(segmentsToSrt([])).toBeNull();
  });
});
