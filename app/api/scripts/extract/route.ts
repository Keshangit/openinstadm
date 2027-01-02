import { NextRequest, NextResponse } from "next/server";
import { getCurrentWorkspaceContext } from "@/lib/workspace-access";
import { resolveDashboardInstagramAccount } from "@/lib/instagram-accounts";
import { extractAndSaveInspirationScript } from "@/lib/scripts/inspiration-extract";

export const maxDuration = 180;

export async function POST(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json().catch(() => ({}))) as {
      url?: string;
      instagramAccountId?: string;
    };
    const account = await resolveDashboardInstagramAccount(
      context.workspaceId,
      body.instagramAccountId ?? null
    );
    if (!account) {
      return NextResponse.json(
        { success: false, error: "Instagram account not connected" },
        { status: 400 }
      );
    }

    const data = await extractAndSaveInspirationScript({
      workspaceId: context.workspaceId,
      instagramAccountId: account.id,
      url: body.url ?? "",
    });

    return NextResponse.json({ success: true, data });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Could not extract the script",
      },
      { status: 400 }
    );
  }
}
