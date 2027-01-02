import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/server";
import { prisma } from "@/lib/db/client";
import { getWorkspaceInstagramAccount } from "@/lib/instagram-accounts";
import { loadMediaInsightDetail } from "@/lib/analytics/load-media-insights";
import { loadAccountDailyViews } from "@/lib/analytics/account-views";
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
import { createCampaignForWorkspace } from "@/lib/campaigns/create";
import { getCampaignList } from "@/lib/server/automations";
import { triggerWorkspaceComments } from "@/lib/polling/comment-reconciler";
import { decryptToken } from "@/lib/meta/oauth";
import { getPublishingLimit } from "@/lib/meta/publish";
import {
  finishInstagramPublish,
  publishInstagramMedia,
  resolvePublishCoverUrl,
  resolvePublishMediaUrl,
} from "@/lib/publish/instagram";
import {
  cancelScheduledPost,
  createScheduledPost,
  listScheduledPosts,
  retryScheduledPost,
} from "@/lib/calendar/schedule";
import { formatIst, utcToIstParts } from "@/lib/calendar/ist";
import {
  extractReelTranscript,
  getStoredReelTranscript,
} from "@/lib/transcripts/extract";
import { extractAndSaveInspirationScript } from "@/lib/scripts/inspiration-extract";
import { storePublishMedia } from "@/lib/publish/media-store";
import { hostRemotePublishMedia } from "@/lib/publish/remote-media";
import {
  decodeBase64Media,
  downloadRemoteMedia,
  sniffContentType,
} from "@/lib/publish/remote-media";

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
        "Account-level Instagram analytics: followers, totals, average score, format breakdown, and views received each day.",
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
        const { account, overview, analytics } = await loadAccountAnalytics(
          instagramAccountId,
          count
        );
        const dailyViews = await loadAccountDailyViews({
          account,
          posts: overview.data.posts,
        });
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
          dailyViews,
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
    "get_reel_transcript",
    {
      title: "Get reel transcript",
      description:
        "Return a stored transcript and saved planning script for one reel, if either exists.",
      inputSchema: z.object({
        mediaId: z.string().describe("Instagram media id from list_posts"),
        instagramAccountId: z.string().optional(),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ mediaId, instagramAccountId }) => {
      try {
        const { account } = await loadAccountAnalytics(instagramAccountId, "all");
        const data = await getStoredReelTranscript({
          instagramAccountId: account.id,
          mediaId,
        });
        return textResult(data ?? { mediaId, hasTranscript: false });
      } catch (err) {
        return errorResult(err instanceof Error ? err.message : "Failed");
      }
    }
  );

  server.registerTool(
    "extract_reel_transcript",
    {
      title: "Extract reel transcript",
      description:
        "Run the Apify Instagram transcript Actor on one of your reels, or on any public Instagram reel URL. A typical reel costs about $0.006 to $0.02. Requires confirm=true.",
      inputSchema: z.object({
        confirm: z.boolean(),
        mediaId: z
          .string()
          .optional()
          .describe("Instagram media id from list_posts"),
        reelUrl: z
          .string()
          .optional()
          .describe("Public Instagram reel URL, including inspiration reels"),
        instagramAccountId: z.string().optional(),
        refresh: z.boolean().optional(),
      }),
      annotations: { readOnlyHint: false },
    },
    async ({ confirm, mediaId, reelUrl, instagramAccountId, refresh }) => {
      try {
        if (!confirm) {
          return errorResult("Set confirm=true to extract a reel transcript");
        }
        const workspaceId = await resolveMcpWorkspaceId();
        const account = await getWorkspaceInstagramAccount(
          workspaceId,
          instagramAccountId ?? null
        );
        if (!account) return errorResult("Instagram account not connected");
        if (reelUrl) {
          const data = await extractAndSaveInspirationScript({
            workspaceId,
            instagramAccountId: account.id,
            url: reelUrl,
          });
          return textResult(data);
        }
        if (!mediaId) {
          return errorResult("Provide mediaId or reelUrl");
        }
        const { analytics } = await loadAccountAnalytics(
          instagramAccountId,
          "all"
        );
        const post = analytics.posts.find((item) => item.id === mediaId);
        const data = await extractReelTranscript({
          workspaceId,
          account,
          mediaId,
          permalink: post?.permalink,
          refresh,
        });
        return textResult(data);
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

  server.registerTool(
    "get_publish_setup",
    {
      title: "Get publish setup",
      description:
        "Check whether Instagram publishing is ready, including remaining publish quota. Upload a reel with upload_publish_media, then publish or schedule with the returned hostedMediaId.",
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
        if (!account) return errorResult("Instagram account not connected");
        let publishingLimit: unknown = null;
        let permissionError: string | null = null;
        try {
          publishingLimit = await getPublishingLimit(
            decryptToken(account.accessToken),
            account.instagramId
          );
        } catch (err) {
          permissionError =
            err instanceof Error
              ? err.message
              : "Could not read publishing limit";
        }
        return textResult({
          account: { id: account.id, username: account.username },
          publishingLimit,
          permissionError,
          reconnectRequired: Boolean(permissionError),
          notes: [
            "Reconnect Instagram after this update so the token includes content publish.",
            "Enable instagram_business_content_publish on the Meta app.",
            "Call upload_publish_media with a public HTTPS URL or fileBase64, then pass hostedMediaId.",
            "Reel covers must be JPEG, 8 MB max. Upload them with upload_publish_media and kind=cover.",
            "Trial reels are shown to non-followers first.",
          ],
        });
      } catch (err) {
        return errorResult(err instanceof Error ? err.message : "Failed");
      }
    }
  );

  server.registerTool(
    "upload_publish_media",
    {
      title: "Upload publish media",
      description:
        "Store a reel, image, or JPEG cover in OpenInstaDM and return a hostedMediaId. Pass a public HTTPS sourceUrl, or fileBase64 with contentType. Use kind=cover for a JPEG thumbnail. Requires confirm=true.",
      inputSchema: z.object({
        confirm: z.boolean(),
        kind: z.enum(["media", "cover"]).optional(),
        sourceUrl: z
          .string()
          .url()
          .optional()
          .describe("Public HTTPS URL of the MP4, MOV, or JPEG"),
        fileBase64: z
          .string()
          .optional()
          .describe("Base64 file bytes when the file is not already at a public URL"),
        contentType: z
          .string()
          .optional()
          .describe("video/mp4, video/quicktime, or image/jpeg"),
      }),
      annotations: { readOnlyHint: false },
    },
    async ({ confirm, kind, sourceUrl, fileBase64, contentType }) => {
      try {
        if (!confirm) {
          return errorResult("Set confirm=true to upload publish media");
        }
        const workspaceId = await resolveMcpWorkspaceId();
        const purpose = kind === "cover" ? "cover" : "media";
        let bytes: Uint8Array;
        let type = contentType;
        if (sourceUrl) {
          const downloaded = await downloadRemoteMedia(sourceUrl);
          bytes = downloaded.bytes;
          type = downloaded.contentType;
        } else if (fileBase64) {
          bytes = decodeBase64Media(fileBase64);
          type = sniffContentType(bytes, contentType);
        } else {
          return errorResult("Provide sourceUrl or fileBase64");
        }
        const stored = await storePublishMedia({
          workspaceId,
          contentType: type || "application/octet-stream",
          bytes,
          purpose,
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        });
        return textResult({
          ...stored,
          hostedMediaId: purpose === "media" ? stored.id : undefined,
          hostedCoverId: purpose === "cover" ? stored.id : undefined,
        });
      } catch (err) {
        return errorResult(err instanceof Error ? err.message : "Upload failed");
      }
    }
  );

  server.registerTool(
    "publish_instagram_post",
    {
      title: "Publish Instagram post",
      description:
        "Publish a reel or image to Instagram with a caption. Upload the file first with upload_publish_media, or pass a public HTTPS mediaUrl. Reels can include a JPEG cover photo. Set trialReel to true to publish a trial reel. Requires confirm=true.",
      inputSchema: z.object({
        confirm: z
          .boolean()
          .describe("Must be true. This posts live to Instagram."),
        mediaUrl: z
          .string()
          .url()
          .optional()
          .describe("Public HTTPS URL of a JPEG or MP4/MOV"),
        hostedMediaId: z
          .string()
          .optional()
          .describe("Id returned by POST /api/mcp/media"),
        coverUrl: z
          .string()
          .url()
          .optional()
          .describe("Public HTTPS JPEG URL used as the reel cover"),
        hostedCoverId: z
          .string()
          .optional()
          .describe("Id returned by POST /api/mcp/media with kind=cover"),
        caption: z.string().max(2200).optional(),
        mediaType: z.enum(["REELS", "IMAGE"]).optional(),
        trialReel: z.boolean().optional(),
        graduationStrategy: z.enum(["MANUAL", "SS_PERFORMANCE"]).optional(),
        shareToFeed: z.boolean().optional(),
        instagramAccountId: z.string().optional(),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (input) => {
      try {
        if (!input.confirm) {
          return errorResult("Set confirm=true to publish to Instagram");
        }
        const workspaceId = await resolveMcpWorkspaceId();
        const account = await getWorkspaceInstagramAccount(
          workspaceId,
          input.instagramAccountId ?? null
        );
        if (!account) return errorResult("Instagram account not connected");
        const mediaType = input.mediaType ?? "REELS";
        if (input.trialReel && mediaType !== "REELS") {
          return errorResult("Trial posts must be reels");
        }
        let mediaUrl = await resolvePublishMediaUrl({
          workspaceId,
          mediaUrl: input.mediaUrl,
          hostedMediaId: input.hostedMediaId,
        });
        if (!input.hostedMediaId) {
          try {
            const hosted = await hostRemotePublishMedia({
              workspaceId,
              url: mediaUrl,
              purpose: "media",
            });
            mediaUrl = hosted.url;
          } catch {
            // Instagram can still fetch some public URLs this server cannot copy.
          }
        }
        const cover = await resolvePublishCoverUrl({
          workspaceId,
          mediaType,
          coverUrl: input.coverUrl,
          hostedCoverId: input.hostedCoverId,
        });
        let coverUrl = cover.coverUrl;
        if (coverUrl && !cover.hostedCoverId) {
          try {
            const hostedCover = await hostRemotePublishMedia({
              workspaceId,
              url: coverUrl,
              purpose: "cover",
            });
            coverUrl = hostedCover.url;
          } catch {
            // Keep the original cover URL if the copy fails.
          }
        }
        const result = await publishInstagramMedia({
          account,
          mediaType,
          mediaUrl,
          caption: input.caption,
          coverUrl: coverUrl ?? undefined,
          shareToFeed: input.shareToFeed,
          trialGraduationStrategy: input.trialReel
            ? input.graduationStrategy ?? "MANUAL"
            : undefined,
        });
        return textResult(result);
      } catch (err) {
        return errorResult(err instanceof Error ? err.message : "Failed");
      }
    }
  );

  server.registerTool(
    "finish_instagram_publish",
    {
      title: "Finish Instagram publish",
      description:
        "Finish publishing a reel after Instagram finishes processing the container.",
      inputSchema: z.object({
        confirm: z.boolean(),
        containerId: z.string(),
        instagramAccountId: z.string().optional(),
      }),
      annotations: { readOnlyHint: false },
    },
    async ({ confirm, containerId, instagramAccountId }) => {
      try {
        if (!confirm) {
          return errorResult("Set confirm=true to publish to Instagram");
        }
        const workspaceId = await resolveMcpWorkspaceId();
        const account = await getWorkspaceInstagramAccount(
          workspaceId,
          instagramAccountId ?? null
        );
        if (!account) return errorResult("Instagram account not connected");
        return textResult(
          await finishInstagramPublish({ account, containerId })
        );
      } catch (err) {
        return errorResult(err instanceof Error ? err.message : "Failed");
      }
    }
  );

  server.registerTool(
    "list_campaigns",
    {
      title: "List campaigns",
      description: "List comment-to-DM campaigns in this workspace.",
      inputSchema: z.object({
        instagramAccountId: z.string().optional(),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ instagramAccountId }) => {
      try {
        const workspaceId = await resolveMcpWorkspaceId();
        const campaigns = await getCampaignList(
          workspaceId,
          instagramAccountId ?? null
        );
        return textResult({
          campaigns: campaigns.map((campaign) => ({
            id: campaign.id,
            name: campaign.name,
            isActive: campaign.isActive,
            postId: campaign.postId,
            pendingNextReel: campaign.pendingNextReel,
            matchAnyPost: campaign.matchAnyPost,
            keywords: campaign.keywords,
            matchAnyWord: campaign.matchAnyWord,
            dmMessage: campaign.dmMessage,
          })),
        });
      } catch (err) {
        return errorResult(err instanceof Error ? err.message : "Failed");
      }
    }
  );

  server.registerTool(
    "create_campaign",
    {
      title: "Create campaign",
      description:
        "Create a comment-to-DM campaign. Target a postId, the next reel, or any post. Set dmTriggerEnabled=true to also reply when someone DMs the keywords. Requires confirm=true.",
      inputSchema: z.object({
        confirm: z.boolean(),
        name: z.string(),
        dmMessage: z.string(),
        keywords: z.array(z.string()).optional(),
        matchAnyWord: z.boolean().optional(),
        postId: z.string().optional(),
        postUrl: z.string().url().optional(),
        pendingNextReel: z.boolean().optional(),
        matchAnyPost: z.boolean().optional(),
        instagramAccountId: z.string().optional(),
        goal: z.string().optional(),
        publicReplyEnabled: z.boolean().optional(),
        publicReplyMessage: z.string().optional(),
        trackedDestinationUrl: z.string().url().optional(),
        openingDmEnabled: z.boolean().optional(),
        openingDmMessage: z.string().optional(),
        openingDmButtonLabel: z.string().optional(),
        dmTriggerEnabled: z
          .boolean()
          .optional()
          .describe("Also reply when someone DMs the campaign keywords"),
        isActive: z.boolean().optional(),
      }),
      annotations: { readOnlyHint: false },
    },
    async (input) => {
      try {
        if (!input.confirm) {
          return errorResult("Set confirm=true to create the campaign");
        }
        const workspaceId = await resolveMcpWorkspaceId();
        const campaign = await createCampaignForWorkspace(workspaceId, {
          name: input.name,
          dmMessage: input.dmMessage,
          keywords: input.keywords ?? [],
          matchAnyWord: input.matchAnyWord ?? false,
          postId: input.postId,
          postUrl: input.postUrl,
          pendingNextReel: input.pendingNextReel ?? false,
          matchAnyPost: input.matchAnyPost ?? false,
          instagramAccountId: input.instagramAccountId,
          goal: input.goal,
          publicReplyEnabled: input.publicReplyEnabled ?? false,
          publicReplyMessage: input.publicReplyMessage,
          trackedDestinationUrl: input.trackedDestinationUrl,
          openingDmEnabled: input.openingDmEnabled ?? false,
          openingDmMessage: input.openingDmMessage,
          openingDmButtonLabel: input.openingDmButtonLabel,
          dmTriggerEnabled: input.dmTriggerEnabled ?? false,
          isActive: input.isActive ?? true,
        });
        return textResult({
          id: campaign.id,
          name: campaign.name,
          postId: campaign.postId,
          pendingNextReel: campaign.pendingNextReel,
          matchAnyPost: campaign.matchAnyPost,
          keywords: campaign.keywords,
          dmTriggerEnabled: campaign.dmTriggerEnabled,
          isActive: campaign.isActive,
        });
      } catch (err) {
        return errorResult(err instanceof Error ? err.message : "Failed");
      }
    }
  );

  server.registerTool(
    "list_scheduled_posts",
    {
      title: "List scheduled posts",
      description: "List content calendar posts. Times are shown in IST.",
      annotations: { readOnlyHint: true },
    },
    async () => {
      try {
        const workspaceId = await resolveMcpWorkspaceId();
        const posts = await listScheduledPosts(workspaceId);
        return textResult({
          timezone: "Asia/Kolkata",
          posts: posts.map((post) => ({
            id: post.id,
            status: post.status,
            mediaType: post.mediaType,
            caption: post.caption,
            mediaUrl: post.mediaUrl,
            coverUrl: post.coverUrl,
            hostedMediaId: post.hostedMediaId,
            hostedCoverId: post.hostedCoverId,
            trialReel: post.trialReel,
            scheduledAtIst: formatIst(post.scheduledAt),
            ...utcToIstParts(post.scheduledAt),
            permalink: post.permalink,
            error: post.error,
          })),
        });
      } catch (err) {
        return errorResult(err instanceof Error ? err.message : "Failed");
      }
    }
  );

  server.registerTool(
    "schedule_instagram_post",
    {
      title: "Schedule Instagram post",
      description:
        "Schedule a reel or image for a future IST date and time. Upload the file first with upload_publish_media, or pass a public HTTPS URL. Temporary URLs are copied into OpenInstaDM so they stay available at publish time. Requires confirm=true.",
      inputSchema: z.object({
        confirm: z.boolean(),
        date: z.string().describe("IST date as YYYY-MM-DD"),
        time: z.string().describe("IST time as HH:MM"),
        mediaUrl: z.string().url().optional(),
        hostedMediaId: z.string().optional(),
        coverUrl: z.string().url().optional(),
        hostedCoverId: z.string().optional(),
        caption: z.string().optional(),
        mediaType: z.enum(["REELS", "IMAGE"]).optional(),
        trialReel: z.boolean().optional(),
        graduationStrategy: z.enum(["MANUAL", "SS_PERFORMANCE"]).optional(),
        instagramAccountId: z.string().optional(),
      }),
      annotations: { readOnlyHint: false },
    },
    async (input) => {
      try {
        if (!input.confirm) {
          return errorResult("Set confirm=true to schedule the post");
        }
        const workspaceId = await resolveMcpWorkspaceId();
        const post = await createScheduledPost({
          workspaceId,
          instagramAccountId: input.instagramAccountId,
          mediaType: input.mediaType,
          mediaUrl: input.mediaUrl,
          hostedMediaId: input.hostedMediaId,
          coverUrl: input.coverUrl,
          hostedCoverId: input.hostedCoverId,
          caption: input.caption,
          trialReel: input.trialReel,
          graduationStrategy: input.graduationStrategy,
          date: input.date,
          time: input.time,
        });
        return textResult({
          id: post.id,
          status: post.status,
          scheduledAtIst: formatIst(post.scheduledAt),
          timezone: "Asia/Kolkata",
        });
      } catch (err) {
        return errorResult(err instanceof Error ? err.message : "Failed");
      }
    }
  );

  server.registerTool(
    "retry_scheduled_post",
    {
      title: "Retry scheduled post",
      description:
        "Retry a failed or overdue scheduled post. Re-hosts the video and cover when the original URLs still work. Requires confirm=true.",
      inputSchema: z.object({
        confirm: z.boolean(),
        id: z.string(),
      }),
      annotations: { readOnlyHint: false },
    },
    async ({ confirm, id }) => {
      try {
        if (!confirm) {
          return errorResult("Set confirm=true to retry the scheduled post");
        }
        const workspaceId = await resolveMcpWorkspaceId();
        const post = await retryScheduledPost(workspaceId, id);
        return textResult({
          id: post.id,
          status: post.status,
          scheduledAtIst: formatIst(post.scheduledAt),
        });
      } catch (err) {
        return errorResult(err instanceof Error ? err.message : "Failed");
      }
    }
  );

  server.registerTool(
    "cancel_scheduled_post",
    {
      title: "Cancel scheduled post",
      description: "Cancel a scheduled or failed calendar post. Requires confirm=true.",
      inputSchema: z.object({
        confirm: z.boolean(),
        id: z.string(),
      }),
      annotations: { readOnlyHint: false },
    },
    async ({ confirm, id }) => {
      try {
        if (!confirm) {
          return errorResult("Set confirm=true to cancel the scheduled post");
        }
        const workspaceId = await resolveMcpWorkspaceId();
        await cancelScheduledPost(workspaceId, id);
        return textResult({ id, status: "CANCELLED" });
      } catch (err) {
        return errorResult(err instanceof Error ? err.message : "Failed");
      }
    }
  );

  server.registerTool(
    "trigger_comment_campaigns",
    {
      title: "Check campaign comments",
      description:
        "Manually read recent comments for active campaigns and queue matching comment-to-DM replies. Optionally pass campaignId. Requires confirm=true.",
      inputSchema: z.object({
        confirm: z.boolean(),
        campaignId: z.string().optional(),
      }),
      annotations: { readOnlyHint: false },
    },
    async ({ confirm, campaignId }) => {
      try {
        if (!confirm) {
          return errorResult("Set confirm=true to check campaign comments");
        }
        const workspaceId = await resolveMcpWorkspaceId();
        const result = await triggerWorkspaceComments({
          workspaceId,
          campaignId,
        });
        return textResult(result);
      } catch (err) {
        return errorResult(err instanceof Error ? err.message : "Failed");
      }
    }
  );
}
