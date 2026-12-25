import { timingSafeEqual } from "crypto";
import { prisma } from "@/lib/db/client";

export function getMcpApiKey(): string | null {
  const value = process.env.MCP_API_KEY?.trim();
  return value ? value : null;
}

export function mcpApiKeyMatches(candidate: string | undefined): boolean {
  const expected = getMcpApiKey();
  if (!expected || !candidate) return false;
  const left = Buffer.from(candidate);
  const right = Buffer.from(expected);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export async function resolveMcpWorkspaceId(): Promise<string> {
  const configured = process.env.MCP_WORKSPACE_ID?.trim();
  if (configured) return configured;

  const accounts = await prisma.instagramAccount.findMany({
    select: { workspaceId: true },
    distinct: ["workspaceId"],
  });
  if (accounts.length === 1) return accounts[0].workspaceId;

  const workspaces = await prisma.workspace.findMany({
    select: { id: true },
    take: 2,
    orderBy: { createdAt: "asc" },
  });
  if (workspaces.length === 1) return workspaces[0].id;

  throw new Error(
    "Set MCP_WORKSPACE_ID so the MCP server knows which workspace to read."
  );
}
