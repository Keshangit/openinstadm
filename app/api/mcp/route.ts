import { createMcpHandler } from "mcp-handler";
import { mcpApiKeyMatches } from "@/lib/mcp/auth";
import { registerAnalyticsTools } from "@/lib/mcp/tools";

export const maxDuration = 180;

const handler = createMcpHandler(
  (server) => {
    registerAnalyticsTools(server);
  },
  {
    serverInfo: {
      name: "openinstadm-analytics",
      version: "1.1.0",
    },
    instructions:
      "Instagram analytics, publishing, calendar, campaigns, and reel transcripts for this OpenInstaDM workspace. Calendar times are IST. Write tools require confirm=true. trigger_comment_campaigns checks recent comments now. extract_reel_transcript runs apple_yang/instagram-transcripts-scraper and typically costs under $0.02 per reel. Reels can include a JPEG cover photo via coverUrl or hostedCoverId. create_campaign can set dmTriggerEnabled so a DM keyword sends the campaign reply. Publishing needs a public HTTPS media URL or a file uploaded to /api/mcp/media.",
  }
);

function readBearerToken(request: Request): string | undefined {
  const header = request.headers.get("authorization");
  if (!header) return undefined;
  const [scheme, token] = header.split(" ");
  if (scheme?.toLowerCase() !== "bearer" || !token) return undefined;
  return token;
}

async function authHandler(request: Request): Promise<Response> {
  if (!mcpApiKeyMatches(readBearerToken(request))) {
    return Response.json(
      { error: "Unauthorized" },
      {
        status: 401,
        headers: { "WWW-Authenticate": "Bearer" },
      }
    );
  }
  return handler(request);
}

export { authHandler as GET, authHandler as POST, authHandler as DELETE };
