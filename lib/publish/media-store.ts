import { prisma } from "@/lib/db/client";
import { getBaseUrl } from "@/lib/env";

const MAX_BYTES = 50 * 1024 * 1024;
const MAX_COVER_BYTES = 8 * 1024 * 1024;
const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "video/mp4",
  "video/quicktime",
]);
const COVER_TYPES = new Set(["image/jpeg", "image/jpg"]);

export function isJpegContentType(contentType: string): boolean {
  const normalized = contentType.split(";")[0]?.trim().toLowerCase();
  return Boolean(normalized && COVER_TYPES.has(normalized));
}

export function hostedMediaUrl(id: string): string {
  return `${getBaseUrl().replace(/\/$/, "")}/api/publish-media/${id}`;
}

export async function storePublishMedia(params: {
  workspaceId: string;
  contentType: string;
  bytes: Uint8Array;
  expiresAt?: Date;
  purpose?: "media" | "cover";
}): Promise<{ id: string; url: string; contentType: string }> {
  const contentType = params.contentType.split(";")[0]?.trim().toLowerCase();
  const cover = params.purpose === "cover";
  if (!contentType || !(cover ? COVER_TYPES : ALLOWED_TYPES).has(contentType)) {
    throw new Error(
      cover
        ? "Upload a JPEG cover photo"
        : "Upload a JPEG image or MP4/MOV video"
    );
  }
  const maxBytes = cover ? MAX_COVER_BYTES : MAX_BYTES;
  if (params.bytes.length === 0 || params.bytes.length > maxBytes) {
    throw new Error(
      cover
        ? "Cover photo must be between 1 byte and 8 MB"
        : "Media must be between 1 byte and 50 MB"
    );
  }

  await prisma.publishMedia.deleteMany({
    where: { expiresAt: { lt: new Date() } },
  });

  const row = await prisma.publishMedia.create({
    data: {
      workspaceId: params.workspaceId,
      contentType,
      bytes: Uint8Array.from(params.bytes),
      expiresAt:
        params.expiresAt ?? new Date(Date.now() + 24 * 60 * 60 * 1000),
    },
    select: { id: true, contentType: true },
  });

  return {
    id: row.id,
    url: hostedMediaUrl(row.id),
    contentType: row.contentType,
  };
}

export async function getPublishMedia(id: string) {
  const row = await prisma.publishMedia.findUnique({ where: { id } });
  if (!row || row.expiresAt.getTime() < Date.now()) return null;
  return row;
}
