import { describe, expect, it } from "vitest";
import {
  parseTranscriptActorItem,
  TRANSCRIPT_PROVIDER_INACTIVE,
} from "../lib/apify/transcript-actor";

describe("parseTranscriptActorItem", () => {
  it("returns a spoken-reel transcript row", () => {
    const item = parseTranscriptActorItem({
      has_transcript: true,
      transcript: "Greatness is not a moment.",
      transcript_language: "en",
      wordCount: 5,
    });
    expect(item.transcript).toContain("Greatness");
  });

  it("explains an inactive discovery provider", () => {
    expect(() =>
      parseTranscriptActorItem({
        errorCode: "PROVIDER_INACTIVE",
        _dataQuality: "diagnostic",
      })
    ).toThrow(TRANSCRIPT_PROVIDER_INACTIVE);
  });
});
