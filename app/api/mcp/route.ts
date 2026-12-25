import { createMcpHandler } from "mcp-handler";
import { mcpApiKeyMatches } from "@/lib/mcp/auth";
import { registerAnalyticsTools } from "@/lib/mcp/tools";

export const maxDuration = 60;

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
      "Instagram analytics, publishing, and campaigns for this OpenInstaDM workspace. Read tools include get_analytics_overview, list_posts, and get_post_report. Write tools publish_instagram_post, finish_instagram_publish, and create_campaign require confirm=true. Publishing needs a public HTTPS media URL or a file uploaded to /api/mcp/media.",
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
