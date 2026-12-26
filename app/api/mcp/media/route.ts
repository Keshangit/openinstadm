import { mcpApiKeyMatches, resolveMcpWorkspaceId } from "@/lib/mcp/auth";
import { storePublishMedia } from "@/lib/publish/media-store";

export const maxDuration = 60;

function readBearerToken(request: Request): string | undefined {
  const header = request.headers.get("authorization");
  if (!header) return undefined;
  const [scheme, token] = header.split(" ");
  if (scheme?.toLowerCase() !== "bearer" || !token) return undefined;
  return token;
}

export async function POST(request: Request) {
  if (!mcpApiKeyMatches(readBearerToken(request))) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    return Response.json({ error: "file is required" }, { status: 400 });
  }
  const purpose = form.get("kind") === "cover" ? "cover" : "media";

  try {
    const workspaceId = await resolveMcpWorkspaceId();
    const stored = await storePublishMedia({
      workspaceId,
      contentType: file.type || "application/octet-stream",
      bytes: new Uint8Array(await file.arrayBuffer()),
      purpose,
    });
    return Response.json({ success: true, data: stored });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Upload failed" },
      { status: 400 }
    );
  }
}
