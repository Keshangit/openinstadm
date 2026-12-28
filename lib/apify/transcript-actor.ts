const ACTOR_ID = "viralanalyzer~instagram-transcript-scraper";
const APIFY_API = "https://api.apify.com/v2";

export const TRANSCRIPT_PROVIDER_INACTIVE =
  "The Instagram transcript Actor cannot discover reels right now because its Bright Data provider is inactive. Add a Bright Data API token as BRIGHTDATA_API_TOKEN, or wait until the Actor owner restores discovery. Nothing was charged.";

export interface TranscriptSegment {
  start: number;
  end: number;
  text: string;
}

export interface TranscriptActorItem {
  url?: string;
  shortcode?: string;
  owner_username?: string;
  caption?: string;
  video_duration?: number;
  has_transcript?: boolean;
  transcript_language?: string | null;
  transcript?: string | null;
  wordCount?: number | null;
  transcribed_seconds?: number | null;
  truncated?: boolean;
  segments?: TranscriptSegment[];
  srt?: string | null;
  errorCode?: string | null;
  errorMessage?: string | null;
  message?: string | null;
  statusMessage?: string | null;
  _dataQuality?: string | null;
}

export interface TranscriptActorResult {
  runId: string;
  item: TranscriptActorItem;
}

export function getApifyToken(): string | null {
  const value = process.env.APIFY_TOKEN?.trim();
  return value ? value : null;
}

export function getBrightDataToken(): string | null {
  const value = process.env.BRIGHTDATA_API_TOKEN?.trim();
  return value ? value : null;
}

export function parseTranscriptActorItem(
  item: TranscriptActorItem | undefined
): TranscriptActorItem {
  if (!item) {
    throw new Error("The transcript Actor returned no reel rows.");
  }
  if (item.errorCode === "PROVIDER_INACTIVE") {
    throw new Error(TRANSCRIPT_PROVIDER_INACTIVE);
  }
  if (item.errorCode === "BYO_TOKEN_REJECTED") {
    throw new Error(
      "Bright Data rejected the BRIGHTDATA_API_TOKEN. Check that the token is active and can run Instagram discovery."
    );
  }
  if (item.errorCode === "NO_REELS_FOUND") {
    throw new Error(
      item.message ||
        "The transcript Actor could not find that public reel. Check the Instagram URL."
    );
  }
  return item;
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
  language?: string;
}): Promise<TranscriptActorResult> {
  const token = getApifyToken();
  if (!token) {
    throw new Error(
      "APIFY_TOKEN is not configured. Add your Apify API token to extract reel transcripts."
    );
  }

  const brightDataApiToken = getBrightDataToken();
  const input: Record<string, unknown> = {
    reelUrls: [params.reelUrl],
    language: params.language ?? "",
    model: "small",
    maxSecondsPerReel: 180,
    includeSrt: true,
  };
  if (brightDataApiToken) {
    input.brightDataApiToken = brightDataApiToken;
  }

  const started = await apifyFetch<{
    data: { id: string; defaultDatasetId: string; status: string };
  }>(`/actors/${ACTOR_ID}/runs?waitForFinish=180`, token, {
    method: "POST",
    body: JSON.stringify(input),
  });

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
