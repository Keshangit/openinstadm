import { NextResponse } from "next/server";
import {
  canManageCampaigns,
  getCurrentWorkspaceContext,
} from "@/lib/workspace-access";
import { storePublishMedia } from "@/lib/publish/media-store";

export const maxDuration = 60;

export async function POST(request: Request) {
  const context = await getCurrentWorkspaceContext();
  if (!context) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  if (!canManageCampaigns(context)) {
    return NextResponse.json(
      { success: false, error: "You do not have permission to upload media" },
      { status: 403 }
    );
  }

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ success: false, error: "file is required" }, { status: 400 });
  }
  const purpose = form.get("kind") === "cover" ? "cover" : "media";

  try {
    const stored = await storePublishMedia({
      workspaceId: context.workspaceId,
      contentType: file.type || "application/octet-stream",
      bytes: new Uint8Array(await file.arrayBuffer()),
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      purpose,
    });
    return NextResponse.json({ success: true, data: stored });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Upload failed" },
      { status: 400 }
    );
  }
}
