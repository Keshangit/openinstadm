import { getMetaGraphApiVersion } from "@/lib/env";
import { PermissionError } from "@/lib/meta/client";

function instagramGraphBase() {
  return `https://graph.instagram.com/${getMetaGraphApiVersion()}`;
}

interface GraphApiError {
  error?: {
    message?: string;
    code?: number;
    error_subcode?: number;
    fbtrace_id?: string;
  };
}

async function graphJson<T>(response: Response): Promise<T> {
  const data = (await response.json()) as T & GraphApiError;
  if (!response.ok || data.error) {
    const message = data.error?.message ?? "Instagram publish request failed";
    const code = data.error?.code ?? response.status;
    if (code === 10 || code === 100 || code === 200) {
      throw new PermissionError(message, data.error?.fbtrace_id);
    }
    throw new Error(message);
  }
  return data;
}

export type TrialGraduationStrategy = "MANUAL" | "SS_PERFORMANCE";

export async function createPublishContainer(params: {
  accessToken: string;
  instagramId: string;
  mediaType: "IMAGE" | "REELS";
  mediaUrl: string;
  caption?: string;
  shareToFeed?: boolean;
  trialGraduationStrategy?: TrialGraduationStrategy;
  coverUrl?: string;
}): Promise<string> {
  const body: Record<string, unknown> = {
    caption: params.caption ?? "",
    access_token: params.accessToken,
  };

  if (params.mediaType === "REELS") {
    body.media_type = "REELS";
    body.video_url = params.mediaUrl;
    if (params.coverUrl) {
      body.cover_url = params.coverUrl;
    }
    if (params.trialGraduationStrategy) {
      body.trial_params = {
        graduation_strategy: params.trialGraduationStrategy,
      };
    } else if (params.shareToFeed !== undefined) {
      body.share_to_feed = params.shareToFeed;
    }
  } else {
    body.image_url = params.mediaUrl;
  }

  let response: Response;
  try {
    response = await fetch(`${instagramGraphBase()}/${params.instagramId}/media`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch (err) {
    const cause =
      err instanceof Error && err.cause instanceof Error
        ? err.cause.message
        : err instanceof Error
          ? err.message
          : "network error";
    throw new Error(`Instagram publish request failed: ${cause}`);
  }
  const data = await graphJson<{ id: string }>(response);
  return data.id;
}

export async function getContainerStatus(
  accessToken: string,
  containerId: string
): Promise<string> {
  const url = new URL(`${instagramGraphBase()}/${containerId}`);
  url.searchParams.set("fields", "status_code");
  url.searchParams.set("access_token", accessToken);
  const response = await fetch(url.toString());
  const data = await graphJson<{ status_code?: string }>(response);
  return data.status_code ?? "IN_PROGRESS";
}

export async function publishContainer(params: {
  accessToken: string;
  instagramId: string;
  containerId: string;
}): Promise<string> {
  const response = await fetch(
    `${instagramGraphBase()}/${params.instagramId}/media_publish`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        creation_id: params.containerId,
        access_token: params.accessToken,
      }),
    }
  );
  const data = await graphJson<{ id: string }>(response);
  return data.id;
}

export async function getPublishedMedia(
  accessToken: string,
  mediaId: string
): Promise<{ id: string; permalink?: string; media_product_type?: string }> {
  const url = new URL(`${instagramGraphBase()}/${mediaId}`);
  url.searchParams.set("fields", "id,permalink,media_product_type,caption");
  url.searchParams.set("access_token", accessToken);
  const response = await fetch(url.toString());
  return graphJson(response);
}

export async function getPublishingLimit(
  accessToken: string,
  instagramId: string
): Promise<unknown> {
  const url = new URL(
    `${instagramGraphBase()}/${instagramId}/content_publishing_limit`
  );
  url.searchParams.set("access_token", accessToken);
  const response = await fetch(url.toString());
  return graphJson(response);
}

export async function waitForContainerReady(
  accessToken: string,
  containerId: string,
  attempts = 10,
  delayMs = 4000
): Promise<string> {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const status = await getContainerStatus(accessToken, containerId);
    if (status === "FINISHED" || status === "PUBLISHED") return status;
    if (status === "ERROR" || status === "EXPIRED") {
      throw new Error(`Instagram container ${status.toLowerCase()}`);
    }
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  return getContainerStatus(accessToken, containerId);
}
