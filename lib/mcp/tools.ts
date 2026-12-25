import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/server";
import { prisma } from "@/lib/db/client";
import { getWorkspaceInstagramAccount } from "@/lib/instagram-accounts";
import { loadMediaInsightDetail } from "@/lib/analytics/load-media-insights";
import {
  buildPostAnalytics,
  mediaTypeLabel,
} from "@/lib/analytics/post-performance";
import {
  loadOverviewData,
  parseOverviewCount,
} from "@/lib/server/overview";
import { getFollowerHistory } from "@/lib/reports/follower-history";
import { resolveMcpWorkspaceId } from "@/lib/mcp/auth";

function textResult(data: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
  };
}

function errorResult(message: string) {
  return {
    isError: true,
    content: [{ type: "text" as const, text: message }],
  };
}

async function loadAccountAnalytics(instagramAccountId?: string, count?: string) {
  const workspaceId = await resolveMcpWorkspaceId();
  const account = await getWorkspaceInstagramAccount(
    workspaceId,
    instagramAccountId ?? null
  );
  if (!account) {
    throw new Error("Instagram account not connected");
  }
  const overview = await loadOverviewData({
    workspaceId,
    account,
    count: parseOverviewCount(count ?? "all"),
  });
  return {
    account,
    overview,
    analytics: buildPostAnalytics(overview.data.posts),
  };
}

export function registerAnalyticsTools(server: McpServer) {
  server.registerTool(
    "list_instagram_accounts",
    {
      title: "List Instagram accounts",
      description:
        "List Instagram accounts connected to this OpenInstaDM workspace.",
      annotations: { readOnlyHint: true },
    },
    async () => {
      try {
        const workspaceId = await resolveMcpWorkspaceId();
        const accounts = await prisma.instagramAccount.findMany({
          where: { workspaceId },
          orderBy: { connectedAt: "desc" },
          select: {
            id: true,
            username: true,
            name: true,
            connectedAt: true,
          },
        });
        return textResult({ accounts });
      } catch (err) {
        return errorResult(err instanceof Error ? err.message : "Failed");
      }
    }
  );

  server.registerTool(
    "get_analytics_overview",
    {
      title: "Get analytics overview",
      description:
        "Account-level Instagram analytics: followers, totals, average score, format breakdown, and weekly views trend.",
      inputSchema: z.object({
        instagramAccountId: z
          .string()
          .optional()
          .describe("Connected account id. Defaults to the newest account."),
        count: z
          .string()
          .optional()
          .describe('Post range: "all" or a number such as "50". Defaults to all.'),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ instagramAccountId, count }) => {
      try {
        const { overview, analytics } = await loadAccountAnalytics(
          instagramAccountId,
          count
        );
        return textResult({
          account: overview.data.account,
          followers: overview.data.followers,
          insightsAvailable: overview.data.insightsAvailable,
          fetchedAt: overview.snapshot.fetchedAt,
          totals: overview.data.totals,
          averageScore: analytics.averageScore,
          averageViews: analytics.averageViews,
          averageEngagementRate: analytics.averageEngagementRate,
          medianViews: analytics.medianViews,
          breakoutCount: analytics.breakoutCount,
          underCount: analytics.underCount,
          topPost: analytics.topPost
            ? {
                id: analytics.topPost.id,
                caption: analytics.topPost.caption,
                score: analytics.topPost.score,
                views: analytics.topPost.views,
              }
            : null,
          formats: analytics.formats,
          trend: analytics.trend,
        });
      } catch (err) {
        return errorResult(err instanceof Error ? err.message : "Failed");
      }
    }
  );

  server.registerTool(
    "list_posts",
    {
      title: "List posts",
      description:
        "Post-by-post leaderboard with score, views, engagement, and outlier flags.",
      inputSchema: z.object({
        instagramAccountId: z.string().optional(),
        count: z.string().optional(),
        query: z.string().optional().describe("Caption search"),
        sort: z
          .enum(["score", "views", "engagement", "date"])
          .optional()
          .describe("Defaults to score"),
        limit: z.number().int().min(1).max(100).optional(),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ instagramAccountId, count, query, sort, limit }) => {
      try {
        const { analytics } = await loadAccountAnalytics(
          instagramAccountId,
          count
        );
        const needle = query?.trim().toLowerCase() ?? "";
        const posts = analytics.posts
          .filter((post) => {
            if (!needle) return true;
            return (
              (post.caption ?? "").toLowerCase().includes(needle) ||
              mediaTypeLabel(post.mediaType).toLowerCase().includes(needle)
            );
          })
          .sort((a, b) => {
            if (sort === "views") return (b.views ?? -1) - (a.views ?? -1);
            if (sort === "engagement") {
              return (b.engagementRate ?? -1) - (a.engagementRate ?? -1);
            }
            if (sort === "date") {
              return (
                new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
              );
            }
            return b.score - a.score;
          })
          .slice(0, limit ?? 25)
          .map((post) => ({
            id: post.id,
            rank: post.rank,
            caption: post.caption,
            mediaType: mediaTypeLabel(post.mediaType),
            timestamp: post.timestamp,
            permalink: post.permalink,
            score: post.score,
            views: post.views,
            reach: post.reach,
            likes: post.likes,
            comments: post.comments,
            saved: post.saved,
            shares: post.shares,
            engagementRate: post.engagementRate,
            vsMedian: post.vsMedian,
            outlier: post.outlier,
          }));
        return textResult({ posts });
      } catch (err) {
        return errorResult(err instanceof Error ? err.message : "Failed");
      }
    }
  );

  server.registerTool(
    "get_post_report",
    {
      title: "Get post report",
      description:
        "Detailed report for one post or reel: lifetime metrics, views over time, engagement over time, 3-second hold, and where the average viewer left.",
      inputSchema: z.object({
        mediaId: z.string().describe("Instagram media id from list_posts"),
        instagramAccountId: z.string().optional(),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ mediaId, instagramAccountId }) => {
      try {
        const { account, analytics } = await loadAccountAnalytics(
          instagramAccountId,
          "all"
        );
        const post = analytics.posts.find((item) => item.id === mediaId);
        if (!post) {
          return errorResult("Post not found in the current analytics range");
        }
        const detail = await loadMediaInsightDetail({
          account,
          mediaId,
          mediaType: post.mediaType,
        });
        return textResult({
          post: {
            id: post.id,
            caption: post.caption,
            mediaType: mediaTypeLabel(post.mediaType),
            timestamp: post.timestamp,
            permalink: post.permalink,
            score: post.score,
            rank: post.rank,
            views: post.views,
            reach: post.reach,
            likes: post.likes,
            comments: post.comments,
            saved: post.saved,
            shares: post.shares,
            engagementRate: post.engagementRate,
            vsMedian: post.vsMedian,
            outlier: post.outlier,
          },
          hook: {
            skipRate: detail.skipRate,
            holdRate: detail.hookHoldRate,
            avgWatchTimeMs: detail.avgWatchTimeMs,
            avgWatchSeconds: detail.avgWatchSeconds,
            totalWatchTimeMs: detail.totalWatchTimeMs,
            retention: detail.retention,
            note: "Instagram reports the 3-second hold and average watch time. It does not return a second-by-second retention curve.",
          },
          viewsOverTime: detail.history,
          engagementOverTime: detail.engagementHistory,
          insightsError: detail.insightsError,
        });
      } catch (err) {
        return errorResult(err instanceof Error ? err.message : "Failed");
      }
    }
  );

  server.registerTool(
    "get_follower_history",
    {
      title: "Get follower history",
      description: "Daily follower totals recorded for the connected account.",
      inputSchema: z.object({
        instagramAccountId: z.string().optional(),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ instagramAccountId }) => {
      try {
        const workspaceId = await resolveMcpWorkspaceId();
        const account = await getWorkspaceInstagramAccount(
          workspaceId,
          instagramAccountId ?? null
        );
        if (!account) {
          return errorResult("Instagram account not connected");
        }
        const history = await getFollowerHistory(account.id);
        return textResult({
          account: { id: account.id, username: account.username },
          history,
        });
      } catch (err) {
        return errorResult(err instanceof Error ? err.message : "Failed");
      }
    }
  );
}
