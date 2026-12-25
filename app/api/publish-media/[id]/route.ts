import { NextRequest } from "next/server";
import { getPublishMedia } from "@/lib/publish/media-store";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const media = await getPublishMedia(id);
  if (!media) {
    return new Response("Not found", { status: 404 });
  }

  return new Response(media.bytes, {
    headers: {
      "Content-Type": media.contentType,
      "Cache-Control": "public, max-age=300",
      "Content-Length": String(media.bytes.length),
    },
  });
}
