import { cookies } from "next/headers";
import { prisma } from "@/lib/db/client";
import { INSTAGRAM_ACCOUNT_COOKIE } from "@/lib/instagram-account-cookie";

export async function canConnectInstagramAccount({
  workspaceId,
  instagramId,
}: {
  workspaceId: string;
  instagramId: string;
}) {
  const existingAccount = await prisma.instagramAccount.findUnique({
    where: { instagramId },
    select: { workspaceId: true },
  });

  if (existingAccount && existingAccount.workspaceId !== workspaceId) {
    return {
      allowed: false,
      reason: "already_connected" as const,
    };
  }

  return {
    allowed: true,
    reason: null,
  };
}

export async function getWorkspaceInstagramAccount(
  workspaceId: string,
  instagramAccountId?: string | null
) {
  if (instagramAccountId && instagramAccountId !== "all") {
    return prisma.instagramAccount.findFirst({
      where: { id: instagramAccountId, workspaceId },
    });
  }

  return prisma.instagramAccount.findFirst({
    where: { workspaceId },
    orderBy: { connectedAt: "desc" },
  });
}

/** Account chosen in the top-bar switcher, or the most recently connected one. */
export async function getSessionInstagramAccount(workspaceId: string) {
  const cookieStore = await cookies();
  const selectedId = cookieStore.get(INSTAGRAM_ACCOUNT_COOKIE)?.value ?? null;
  return getWorkspaceInstagramAccount(workspaceId, selectedId);
}

/**
 * Dashboard APIs honor an explicit account id, otherwise the session selection.
 * MCP and cron keep calling getWorkspaceInstagramAccount so they stay independent
 * of the browser cookie.
 */
export async function resolveDashboardInstagramAccount(
  workspaceId: string,
  instagramAccountId?: string | null
) {
  if (instagramAccountId && instagramAccountId !== "all") {
    return getWorkspaceInstagramAccount(workspaceId, instagramAccountId);
  }
  return getSessionInstagramAccount(workspaceId);
}

