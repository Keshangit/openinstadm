import { describe, expect, it } from "vitest";
import { resolvePublishMediaUrl } from "../lib/publish/instagram";

describe("resolvePublishMediaUrl", () => {
  it("accepts a public HTTPS URL", async () => {
    await expect(
      resolvePublishMediaUrl({
        workspaceId: "ws_1",
        mediaUrl: "https://cdn.example.com/reel.mp4",
      })
    ).resolves.toBe("https://cdn.example.com/reel.mp4");
  });

  it("rejects missing or non-HTTPS media", async () => {
    await expect(
      resolvePublishMediaUrl({ workspaceId: "ws_1" })
    ).rejects.toThrow("Provide a public mediaUrl or hostedMediaId");
    await expect(
      resolvePublishMediaUrl({
        workspaceId: "ws_1",
        mediaUrl: "http://cdn.example.com/reel.mp4",
      })
    ).rejects.toThrow("mediaUrl must be a public HTTPS URL");
  });
});
