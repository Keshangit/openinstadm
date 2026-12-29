import type {
  InstagramAccount,
  Prisma,
  ReelTranscript,
} from "@/app/generated/prisma/client";
import { prisma } from "@/lib/db/client";
import { decryptToken } from "@/lib/meta/oauth";
import { getMetaGraphApiVersion } from "@/lib/env";
import {
  runInstagramTranscriptActor,
  type TranscriptSegment,
} from "@/lib/apify/transcript-actor";

export interface ReelTranscriptView {
  mediaId: string;
  permalink: string | null;
  shortcode: string | null;
  transcript: string | null;
  script: string | null;
  language: string | null;
  srt: string | null;
  wordCount: number | null;
  hasTranscript: boolean;
  truncated: boolean;
  segments: TranscriptSegment[];
  errorCode: string | null;
  errorMessage: string | null;
  updatedAt: string;
}

function asSegments(value: unknown): TranscriptSegment[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const row = entry as { start?: unknown; end?: unknown; text?: unknown };
    if (typeof row.text !== "string") return [];
    return [
      {
        start: typeof row.start === "number" ? row.start : 0,
        end: typeof row.end === "number" ? row.end : 0,
        text: row.text,
      },
    ];
  });
}

export function toTranscriptView(row: ReelTranscript): ReelTranscriptView {
  return {
    mediaId: row.mediaId,
    permalink: row.permalink,
    shortcode: row.shortcode,
    transcript: row.transcript,
    script: row.script ?? row.transcript,
    language: row.language,
    srt: row.srt,
    wordCount: row.wordCount,
    hasTranscript: row.hasTranscript,
    truncated: row.truncated,
    segments: asSegments(row.segments),
    errorCode: row.errorCode,
    errorMessage: row.errorMessage,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function getStoredReelTranscript(params: {
  instagramAccountId: string;
  mediaId: string;
}): Promise<ReelTranscriptView | null> {
  const row = await prisma.reelTranscript.findUnique({
    where: {
      instagramAccountId_mediaId: {
        instagramAccountId: params.instagramAccountId,
        mediaId: params.mediaId,
      },
    },
  });
  return row ? toTranscriptView(row) : null;
}

export async function listStoredReelTranscripts(
  instagramAccountId: string
): Promise<ReelTranscriptView[]> {
  const rows = await prisma.reelTranscript.findMany({
    where: { instagramAccountId },
    orderBy: { updatedAt: "desc" },
  });
  return rows.map(toTranscriptView);
}

export async function saveReelScript(params: {
  workspaceId: string;
  instagramAccountId: string;
  mediaId: string;
  permalink?: string | null;
  script: string;
}): Promise<ReelTranscriptView> {
  const script = params.script.trim();
  const row = await prisma.reelTranscript.upsert({
    where: {
      instagramAccountId_mediaId: {
        instagramAccountId: params.instagramAccountId,
        mediaId: params.mediaId,
      },
    },
    create: {
      workspaceId: params.workspaceId,
      instagramAccountId: params.instagramAccountId,
      mediaId: params.mediaId,
      permalink: params.permalink ?? null,
      script: script || null,
    },
    update: {
      permalink: params.permalink ?? undefined,
      script: script || null,
    },
  });
  return toTranscriptView(row);
}

async function resolvePermalink(params: {
  account: Pick<InstagramAccount, "accessToken">;
  mediaId: string;
  permalink?: string | null;
}): Promise<string> {
  if (params.permalink) return params.permalink;

  const token = decryptToken(params.account.accessToken);
  const url = new URL(
    `https://graph.instagram.com/${getMetaGraphApiVersion()}/${params.mediaId}`
  );
  url.searchParams.set("fields", "id,permalink,media_type");
  url.searchParams.set("access_token", token);
  const response = await fetch(url);
  const body = (await response.json()) as {
    permalink?: string;
    error?: { message?: string };
  };
  if (!response.ok || !body.permalink) {
    throw new Error(
      body.error?.message || "Could not load the Instagram reel URL."
    );
  }
  return body.permalink;
}

export async function extractInspirationTranscript(reelUrl: string) {
  const { item } = await runInstagramTranscriptActor({ reelUrl });
  if (!item.hasTranscript || !item.transcript) {
    throw new Error(item.errorMessage || "This reel has no detectable speech.");
  }
  return item;
}

export async function extractReelTranscript(params: {
  workspaceId: string;
  account: Pick<InstagramAccount, "id" | "accessToken">;
  mediaId: string;
  permalink?: string | null;
  refresh?: boolean;
}): Promise<ReelTranscriptView> {
  if (!params.refresh) {
    const existing = await getStoredReelTranscript({
      instagramAccountId: params.account.id,
      mediaId: params.mediaId,
    });
    if (existing?.hasTranscript) return existing;
  }

  const permalink = await resolvePermalink({
    account: params.account,
    mediaId: params.mediaId,
    permalink: params.permalink,
  });
  const { runId, item: parsed } = await runInstagramTranscriptActor({
    reelUrl: permalink,
  });
  const hasTranscript = parsed.hasTranscript;
  const errorMessage = parsed.errorMessage;
  const existing = await prisma.reelTranscript.findUnique({
    where: {
      instagramAccountId_mediaId: {
        instagramAccountId: params.account.id,
        mediaId: params.mediaId,
      },
    },
    select: { script: true, transcript: true },
  });
  const keepEditedScript = Boolean(
    existing?.script && existing.script !== existing.transcript
  );
  const script = keepEditedScript
    ? existing?.script ?? null
    : parsed.transcript ?? existing?.script ?? null;

  const row = await prisma.reelTranscript.upsert({
    where: {
      instagramAccountId_mediaId: {
        instagramAccountId: params.account.id,
        mediaId: params.mediaId,
      },
    },
    create: {
      workspaceId: params.workspaceId,
      instagramAccountId: params.account.id,
      mediaId: params.mediaId,
      permalink,
      shortcode: parsed.shortcode ?? null,
      transcript: parsed.transcript ?? null,
      script,
      language: null,
      srt: parsed.srt ?? null,
      wordCount: parsed.wordCount ?? null,
      hasTranscript,
      truncated: false,
      segments: (parsed.segments ?? []) as unknown as Prisma.InputJsonValue,
      errorCode: null,
      errorMessage,
      actorRunId: runId,
    },
    update: {
      permalink,
      shortcode: parsed.shortcode ?? null,
      transcript: parsed.transcript ?? null,
      script,
      language: null,
      srt: parsed.srt ?? null,
      wordCount: parsed.wordCount ?? null,
      hasTranscript,
      truncated: false,
      segments: (parsed.segments ?? []) as unknown as Prisma.InputJsonValue,
      errorCode: null,
      errorMessage,
      actorRunId: runId,
    },
  });

  return toTranscriptView(row);
}
