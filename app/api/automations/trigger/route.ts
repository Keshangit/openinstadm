import { NextRequest, NextResponse } from "next/server";
import {
  canManageCampaigns,
  getCurrentWorkspaceContext,
} from "@/lib/workspace-access";
import { triggerWorkspaceComments } from "@/lib/polling/comment-reconciler";

export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  if (!canManageCampaigns(context)) {
    return NextResponse.json(
      { success: false, error: "You do not have permission to trigger campaigns" },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json().catch(() => ({}))) as {
      campaignId?: string;
    };
    const result = await triggerWorkspaceComments({
      workspaceId: context.workspaceId,
      campaignId: body.campaignId,
    });
    return NextResponse.json({ success: true, data: result });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Could not check comments",
      },
      { status: 400 }
    );
  }
}
