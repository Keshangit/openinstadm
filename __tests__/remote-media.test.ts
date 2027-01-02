import { describe, expect, it } from "vitest";
import {
  decodeBase64Media,
  isPrivateIp,
  sniffContentType,
} from "../lib/publish/remote-media";
import { describeError, isTransientPublishError } from "../lib/publish/errors";

describe("remote media helpers", () => {
  it("rejects private addresses", () => {
    expect(isPrivateIp("127.0.0.1")).toBe(true);
    expect(isPrivateIp("10.0.0.4")).toBe(true);
    expect(isPrivateIp("192.168.1.9")).toBe(true);
    expect(isPrivateIp("8.8.8.8")).toBe(false);
  });

  it("sniffs JPEG and MP4 when the header is generic", () => {
    expect(sniffContentType(Uint8Array.from([0xff, 0xd8, 0xff, 0x00]), "application/octet-stream")).toBe(
      "image/jpeg"
    );
    const mp4 = new Uint8Array(12);
    mp4.set([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
    expect(sniffContentType(mp4, "binary/octet-stream")).toBe("video/mp4");
  });

  it("decodes raw and data-URL base64", () => {
    expect(Array.from(decodeBase64Media("AQID"))).toEqual([1, 2, 3]);
    expect(Array.from(decodeBase64Media("data:image/jpeg;base64,AQID"))).toEqual([1, 2, 3]);
  });
});

describe("publish errors", () => {
  it("keeps the fetch cause and marks it transient", () => {
    const error = new Error("fetch failed");
    error.cause = Object.assign(new Error("connect timeout"), { code: "UND_ERR_CONNECT_TIMEOUT" });
    expect(describeError(error)).toContain("fetch failed");
    expect(isTransientPublishError(describeError(error))).toBe(true);
  });
});
