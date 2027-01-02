import { NextResponse } from "next/server";
import { getCurrentWorkspaceId } from "@/lib/workspace-access";
import { prisma } from "@/lib/db/client";
import { getSessionInstagramAccount } from "@/lib/instagram-accounts";

/**
 * The workspace's connected Instagram accounts — just enough for an account
 * selector. This is a single indexed query, unlike /api/dashboard/stats which
 * runs the full analytics aggregation. Pages that only need the account list
 * (e.g. the inbox) should use this so they aren't gated on heavy stats.
 */
export async function GET() {
  const workspaceId = await getCurrentWorkspaceId();
  if (!workspaceId) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  const [instagramAccounts, selected] = await Promise.all([
    prisma.instagramAccount.findMany({
      where: { workspaceId },
      orderBy: { connectedAt: "desc" },
      select: { id: true, username: true, instagramId: true, name: true },
    }),
    getSessionInstagramAccount(workspaceId),
  ]);

  return NextResponse.json(
    {
      success: true,
      data: {
        instagramAccounts,
        selectedInstagramAccountId: selected?.id ?? instagramAccounts[0]?.id ?? null,
      },
    },
    { headers: { "Cache-Control": "private, no-store, must-revalidate" } }
  );
}
