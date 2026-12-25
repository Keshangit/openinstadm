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
      version: "1.0.0",
    },
    instructions:
      "Read-only Instagram analytics for this OpenInstaDM workspace. Start with list_instagram_accounts or get_analytics_overview, then list_posts and get_post_report.",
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
