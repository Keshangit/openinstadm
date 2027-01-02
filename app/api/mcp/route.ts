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
      "Instagram analytics, publishing, calendar, campaigns, and reel transcripts for this OpenInstaDM workspace. Calendar times are IST. Write tools require confirm=true. Upload reels and covers with upload_publish_media using sourceUrl or fileBase64, then publish or schedule with hostedMediaId. extract_reel_transcript accepts mediaId or a public reelUrl and typically costs under $0.02 per reel. create_campaign can set dmTriggerEnabled so a DM keyword sends the campaign reply.",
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
