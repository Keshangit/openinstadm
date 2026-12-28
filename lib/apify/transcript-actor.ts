const ACTOR_ID = "apple_yang~instagram-transcripts-scraper";
const APIFY_API = "https://api.apify.com/v2";
const MAX_CHARGE_USD = "0.05";

export interface TranscriptSegment {
  start: number;
  end: number;
  text: string;
}

export interface TranscriptActorItem {
  url?: string;
  code?: string;
  shortcode?: string;
  text?: string | null;
  transcript?: string | null;
  segments?: TranscriptSegment[];
  errMsg?: string | null;
  errorMessage?: string | null;
}

export interface TranscriptActorResult {
  runId: string;
  item: NormalizedTranscriptItem;
}

export interface NormalizedTranscriptItem {
  url: string | null;
  shortcode: string | null;
  transcript: string | null;
  wordCount: number | null;
  hasTranscript: boolean;
  segments: TranscriptSegment[];
  srt: string | null;
  errorMessage: string | null;
}

export function getApifyToken(): string | null {
  const value = process.env.APIFY_TOKEN?.trim();
  return value ? value : null;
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
        text: row.text.trim(),
      },
    ];
  });
}

function formatSrtTime(seconds: number): string {
  const totalMs = Math.max(0, Math.round(seconds * 1000));
  const hours = Math.floor(totalMs / 3_600_000);
  const minutes = Math.floor((totalMs % 3_600_000) / 60_000);
  const secs = Math.floor((totalMs % 60_000) / 1000);
  const ms = totalMs % 1000;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

export function segmentsToSrt(segments: TranscriptSegment[]): string | null {
  if (segments.length === 0) return null;
  return segments
    .map(
      (segment, index) =>
        `${index + 1}\n${formatSrtTime(segment.start)} --> ${formatSrtTime(segment.end)}\n${segment.text}`
    )
    .join("\n\n");
}

export function parseTranscriptActorItem(
  item: TranscriptActorItem | undefined
): NormalizedTranscriptItem {
  if (!item) {
    throw new Error("The transcript Actor returned no reel rows.");
  }

  const errorMessage = item.errMsg?.trim() || item.errorMessage?.trim() || null;
  const transcript = (item.text ?? item.transcript ?? "").trim() || null;
  const segments = asSegments(item.segments);
  const hasTranscript = Boolean(transcript) && !errorMessage;

  if (errorMessage && !hasTranscript) {
    throw new Error(errorMessage);
  }

  return {
    url: item.url ?? null,
    shortcode: item.code ?? item.shortcode ?? null,
    transcript,
    wordCount: transcript ? transcript.split(/\s+/).filter(Boolean).length : null,
    hasTranscript,
    segments,
    srt: segmentsToSrt(segments),
    errorMessage: hasTranscript
      ? null
      : "This reel has no detectable speech, so there is no transcript.",
  };
}

async function apifyFetch<T>(
  path: string,
  token: string,
  init?: RequestInit
): Promise<T> {
  const response = await fetch(`${APIFY_API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const body = (await response.json().catch(() => null)) as
    | T
    | { error?: { message?: string } }
    | null;
  if (!response.ok) {
    const message =
      body && typeof body === "object" && "error" in body
        ? body.error?.message
        : null;
    throw new Error(message || `Apify request failed (${response.status})`);
  }
  return body as T;
}

export async function runInstagramTranscriptActor(params: {
  reelUrl: string;
}): Promise<TranscriptActorResult> {
  const token = getApifyToken();
  if (!token) {
    throw new Error(
      "APIFY_TOKEN is not configured. Add your Apify API token to extract reel transcripts."
    );
  }

  const started = await apifyFetch<{
    data: { id: string; defaultDatasetId: string; status: string };
  }>(
    `/actors/${ACTOR_ID}/runs?waitForFinish=180&maxTotalChargeUsd=${MAX_CHARGE_USD}`,
    token,
    {
      method: "POST",
      body: JSON.stringify({
        videoUrl: params.reelUrl,
        bulkUrls: [],
        enhancedcrawl: true,
      }),
    }
  );

  let run = started.data;
  const deadline = Date.now() + 180_000;
  while (
    run.status !== "SUCCEEDED" &&
    run.status !== "FAILED" &&
    run.status !== "ABORTED" &&
    run.status !== "TIMED-OUT" &&
    Date.now() < deadline
  ) {
    await new Promise((resolve) => setTimeout(resolve, 3000));
    const polled = await apifyFetch<{
      data: { id: string; defaultDatasetId: string; status: string };
    }>(`/actor-runs/${run.id}`, token);
    run = polled.data;
  }

  if (run.status !== "SUCCEEDED") {
    throw new Error(`Transcript Actor run ${run.status.toLowerCase()}.`);
  }

  const items = await apifyFetch<TranscriptActorItem[]>(
    `/datasets/${run.defaultDatasetId}/items?clean=true&format=json`,
    token
  );
  return {
    runId: run.id,
    item: parseTranscriptActorItem(items[0]),
  };
}
