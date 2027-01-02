import { NextRequest, NextResponse } from "next/server";
import { getCurrentWorkspaceId } from "@/lib/workspace-access";
import { resolveDashboardInstagramAccount } from "@/lib/instagram-accounts";
import { loadMediaInsightDetail } from "@/lib/analytics/load-media-insights";

export const maxDuration = 30;

export async function GET(request: NextRequest) {
  const workspaceId = await getCurrentWorkspaceId();
  if (!workspaceId) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  const mediaId = request.nextUrl.searchParams.get("mediaId");
  const mediaType = request.nextUrl.searchParams.get("mediaType");
  if (!mediaId) {
    return NextResponse.json(
      { success: false, error: "mediaId is required" },
      { status: 400 }
    );
  }

  const account = await resolveDashboardInstagramAccount(
    workspaceId,
    request.nextUrl.searchParams.get("instagramAccountId")
  );
  if (!account) {
    return NextResponse.json(
      { success: false, error: "Instagram account not connected" },
      { status: 400 }
    );
  }

  const data = await loadMediaInsightDetail({
    account,
    mediaId,
    mediaType,
  });

  return NextResponse.json({
    success: true,
    data,
  });
}
