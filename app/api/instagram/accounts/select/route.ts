import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/client";
import { getCurrentWorkspaceId } from "@/lib/workspace-access";
import {
  INSTAGRAM_ACCOUNT_COOKIE,
  instagramAccountCookieOptions,
} from "@/lib/instagram-account-cookie";

export async function POST(request: NextRequest) {
  const workspaceId = await getCurrentWorkspaceId();
  if (!workspaceId) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    instagramAccountId?: string;
  };
  const instagramAccountId = body.instagramAccountId?.trim();
  if (!instagramAccountId) {
    return NextResponse.json(
      { success: false, error: "instagramAccountId is required" },
      { status: 400 }
    );
  }

  const account = await prisma.instagramAccount.findFirst({
    where: { id: instagramAccountId, workspaceId },
    select: { id: true, username: true },
  });
  if (!account) {
    return NextResponse.json(
      { success: false, error: "Instagram account not found" },
      { status: 404 }
    );
  }

  const response = NextResponse.json({ success: true, data: account });
  response.cookies.set(
    INSTAGRAM_ACCOUNT_COOKIE,
    account.id,
    instagramAccountCookieOptions()
  );
  return response;
}
