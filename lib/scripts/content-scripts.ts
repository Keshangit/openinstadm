import type { ContentScript } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/db/client";

export interface ContentScriptView {
  id: string;
  title: string;
  sourceScript: string | null;
  script: string;
  caption: string | null;
  mediaId: string | null;
  permalink: string | null;
  plannedDate: string | null;
  plannedTime: string | null;
  hostedMediaId: string | null;
  hostedCoverId: string | null;
  updatedAt: string;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

export function toContentScriptView(row: ContentScript): ContentScriptView {
  return {
    id: row.id,
    title: row.title,
    sourceScript: row.sourceScript,
    script: row.script,
    caption: row.caption,
    mediaId: row.mediaId,
    permalink: row.permalink,
    plannedDate: row.plannedDate,
    plannedTime: row.plannedTime,
    hostedMediaId: row.hostedMediaId,
    hostedCoverId: row.hostedCoverId,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function cleanDate(value: string | null | undefined): string | null {
  if (!value) return null;
  if (!DATE_RE.test(value)) throw new Error("Planned date must be YYYY-MM-DD");
  return value;
}

function cleanTime(value: string | null | undefined): string | null {
  if (!value) return null;
  if (!TIME_RE.test(value)) throw new Error("Planned time must be HH:MM");
  return value;
}

export async function listContentScripts(
  instagramAccountId: string
): Promise<ContentScriptView[]> {
  const rows = await prisma.contentScript.findMany({
    where: { instagramAccountId },
    orderBy: { updatedAt: "desc" },
  });
  return rows.map(toContentScriptView);
}

export async function createContentScript(params: {
  workspaceId: string;
  instagramAccountId: string;
  title?: string;
  sourceScript?: string | null;
  script?: string;
  caption?: string | null;
  mediaId?: string | null;
  permalink?: string | null;
  plannedDate?: string | null;
  plannedTime?: string | null;
}): Promise<ContentScriptView> {
  const mediaId = params.mediaId?.trim() || null;
  if (mediaId) {
    const existing = await prisma.contentScript.findUnique({
      where: {
        instagramAccountId_mediaId: {
          instagramAccountId: params.instagramAccountId,
          mediaId,
        },
      },
    });
    if (existing) return toContentScriptView(existing);
  }

  const row = await prisma.contentScript.create({
    data: {
      workspaceId: params.workspaceId,
      instagramAccountId: params.instagramAccountId,
      title: params.title?.trim() || "Untitled script",
      sourceScript: params.sourceScript?.trim() || null,
      script: params.script ?? "",
      caption: params.caption?.trim() || null,
      mediaId,
      permalink: params.permalink ?? null,
      plannedDate: cleanDate(params.plannedDate),
      plannedTime: cleanTime(params.plannedTime),
    },
  });
  return toContentScriptView(row);
}

export async function updateContentScript(params: {
  workspaceId: string;
  id: string;
  title?: string;
  sourceScript?: string | null;
  script?: string;
  caption?: string | null;
  permalink?: string | null;
  plannedDate?: string | null;
  plannedTime?: string | null;
  hostedMediaId?: string | null;
  hostedCoverId?: string | null;
}): Promise<ContentScriptView> {
  const existing = await prisma.contentScript.findFirst({
    where: { id: params.id, workspaceId: params.workspaceId },
  });
  if (!existing) throw new Error("Script not found");

  const row = await prisma.contentScript.update({
    where: { id: existing.id },
    data: {
      ...(params.title !== undefined
        ? { title: params.title.trim() || "Untitled script" }
        : {}),
      ...(params.sourceScript !== undefined
        ? { sourceScript: params.sourceScript?.trim() || null }
        : {}),
      ...(params.script !== undefined ? { script: params.script } : {}),
      ...(params.caption !== undefined
        ? { caption: params.caption?.trim() || null }
        : {}),
      ...(params.permalink !== undefined ? { permalink: params.permalink } : {}),
      ...(params.plannedDate !== undefined
        ? { plannedDate: cleanDate(params.plannedDate) }
        : {}),
      ...(params.plannedTime !== undefined
        ? { plannedTime: cleanTime(params.plannedTime) }
        : {}),
      ...(params.hostedMediaId !== undefined
        ? { hostedMediaId: params.hostedMediaId }
        : {}),
      ...(params.hostedCoverId !== undefined
        ? { hostedCoverId: params.hostedCoverId }
        : {}),
    },
  });
  return toContentScriptView(row);
}

export async function deleteContentScript(params: {
  workspaceId: string;
  id: string;
}): Promise<void> {
  const existing = await prisma.contentScript.findFirst({
    where: { id: params.id, workspaceId: params.workspaceId },
    select: { id: true },
  });
  if (!existing) throw new Error("Script not found");
  await prisma.contentScript.delete({ where: { id: existing.id } });
}
