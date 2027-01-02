const REEL_PATH = /(?:^|\/)(?:reel|reels|p|tv)\/([A-Za-z0-9_-]+)/;

export interface InspirationReelUrl {
  url: string;
  shortcode: string;
}

/** Accept a public Instagram reel or post URL and return a stable reel URL. */
export function parseInspirationReelUrl(input: string): InspirationReelUrl {
  const raw = input.trim();
  if (!raw) throw new Error("Paste an Instagram reel URL");

  let parsed: URL;
  try {
    parsed = new URL(raw.includes("://") ? raw : `https://${raw}`);
  } catch {
    throw new Error("Paste a valid Instagram reel URL");
  }

  const host = parsed.hostname.replace(/^www\./, "").toLowerCase();
  if (host !== "instagram.com" && host !== "instagr.am") {
    throw new Error("The inspiration URL must be an Instagram reel");
  }

  const match = parsed.pathname.match(REEL_PATH);
  if (!match) {
    throw new Error("Paste an Instagram reel URL, such as instagram.com/reel/...");
  }

  return {
    shortcode: match[1],
    url: `https://www.instagram.com/reel/${match[1]}/`,
  };
}
