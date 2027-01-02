import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { storePublishMedia } from "@/lib/publish/media-store";

const MAX_REDIRECTS = 5;
const DOWNLOAD_TIMEOUT_MS = 45_000;

export function isPrivateIp(ip: string): boolean {
  const value = ip.toLowerCase();
  if (value === "::1" || value === "0.0.0.0") return true;
  if (value.startsWith("127.") || value.startsWith("10.") || value.startsWith("192.168.")) {
    return true;
  }
  if (value.startsWith("169.254.") || value.startsWith("fc") || value.startsWith("fd") || value.startsWith("fe80:")) {
    return true;
  }
  const mapped = value.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateIp(mapped[1]);
  const parts = value.split(".").map(Number);
  if (parts.length === 4 && parts.every((part) => Number.isInteger(part))) {
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
  }
  return false;
}

export function sniffContentType(bytes: Uint8Array, headerType?: string | null): string {
  const header = headerType?.split(";")[0]?.trim().toLowerCase() ?? "";
  if (header === "image/jpg") return "image/jpeg";
  if (header === "image/jpeg" || header === "video/mp4" || header === "video/quicktime") {
    return header;
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (bytes.length >= 12) {
    const brand = String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]);
    if (brand === "ftyp") {
      const kind = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]).toLowerCase();
      return kind.startsWith("qt") ? "video/quicktime" : "video/mp4";
    }
  }
  return header || "application/octet-stream";
}

async function assertPublicHttpsUrl(raw: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error("Media URL must be a valid HTTPS URL");
  }
  if (parsed.protocol !== "https:") {
    throw new Error("Media URL must be a public HTTPS URL");
  }
  const host = parsed.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) {
    throw new Error("Media URL must be a public HTTPS URL");
  }
  const addresses = isIP(host)
    ? [{ address: host }]
    : await lookup(host, { all: true });
  if (addresses.length === 0 || addresses.some((entry) => isPrivateIp(entry.address))) {
    throw new Error("Media URL must be a public HTTPS URL");
  }
  return parsed;
}

export async function downloadRemoteMedia(url: string): Promise<{
  bytes: Uint8Array;
  contentType: string;
}> {
  let current = await assertPublicHttpsUrl(url);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const response = await fetch(current, {
      redirect: "manual",
      signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
      headers: { Accept: "image/jpeg,video/mp4,video/quicktime,*/*" },
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) throw new Error("Media URL redirected without a location");
      current = await assertPublicHttpsUrl(new URL(location, current).toString());
      continue;
    }
    if (!response.ok) {
      throw new Error(`Could not download media (${response.status})`);
    }
    const buffer = new Uint8Array(await response.arrayBuffer());
    return {
      bytes: buffer,
      contentType: sniffContentType(buffer, response.headers.get("content-type")),
    };
  }
  throw new Error("Media URL redirected too many times");
}

export async function hostRemotePublishMedia(params: {
  workspaceId: string;
  url: string;
  purpose?: "media" | "cover";
  expiresAt?: Date;
}): Promise<{ id: string; url: string; contentType: string }> {
  const downloaded = await downloadRemoteMedia(params.url);
  return storePublishMedia({
    workspaceId: params.workspaceId,
    contentType: downloaded.contentType,
    bytes: downloaded.bytes,
    purpose: params.purpose,
    expiresAt: params.expiresAt,
  });
}

export function decodeBase64Media(value: string): Uint8Array {
  const trimmed = value.trim().replace(/^data:[^;]+;base64,/, "");
  if (!trimmed) throw new Error("fileBase64 is empty");
  const bytes = Uint8Array.from(Buffer.from(trimmed, "base64"));
  if (bytes.length === 0) throw new Error("fileBase64 is not valid base64");
  return bytes;
}
