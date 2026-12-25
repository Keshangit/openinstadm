import { prisma } from "@/lib/db/client";
import { generateTrackedLinkSlug } from "@/lib/tracking/server";
import { generateReportShareSlug } from "@/lib/reports/share";
import { invalidateCampaignsCache } from "@/lib/server/automations";
import { invalidateWorkspaceStats } from "@/lib/server/stats";
import {
  createAutomationSchema,
  type CreateAutomationInput,
} from "@/lib/campaigns/schema";

export async function createCampaignForWorkspace(
  workspaceId: string,
  input: unknown
) {
  const parsed = createAutomationSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Invalid campaign input");
  }
  return createCampaign(workspaceId, parsed.data);
}

async function createCampaign(
  workspaceId: string,
  data: CreateAutomationInput
) {
  const requestedInstagramAccountId =
    data.instagramAccountId && data.instagramAccountId !== "all"
      ? data.instagramAccountId
      : null;

  const instagramAccount = requestedInstagramAccountId
    ? await prisma.instagramAccount.findFirst({
        where: { id: requestedInstagramAccountId, workspaceId },
      })
    : await prisma.instagramAccount.findFirst({
        where: { workspaceId },
        orderBy: { connectedAt: "desc" },
      });

  if (!instagramAccount) {
    throw new Error("Connect Instagram before creating campaigns");
  }

  const linkCreates: {
    workspaceId: string;
    slug: string;
    label: string;
    destinationUrl: string;
  }[] = [];
  if (data.trackedDestinationUrl) {
    linkCreates.push({
      workspaceId,
      slug: generateTrackedLinkSlug(),
      label: "Primary campaign link",
      destinationUrl: data.trackedDestinationUrl,
    });
  }
  if (data.secondaryDestinationUrl) {
    linkCreates.push({
      workspaceId,
      slug: generateTrackedLinkSlug(),
      label: data.secondaryButtonLabel?.trim() || "Open link",
      destinationUrl: data.secondaryDestinationUrl,
    });
  }

  const isSpecificPost = !data.pendingNextReel && !data.matchAnyPost;
  const publicReplyList = (
    data.publicReplyMessages.length > 0
      ? data.publicReplyMessages
      : data.publicReplyMessage
        ? [data.publicReplyMessage]
        : []
  )
    .map((message) => message.trim())
    .filter(Boolean);

  const automation = await prisma.automation.create({
    data: {
      name: data.name,
      goal: data.goal,
      postId: isSpecificPost ? data.postId : null,
      postUrl: isSpecificPost ? data.postUrl : null,
      pendingNextReel: data.pendingNextReel,
      matchAnyPost: data.matchAnyPost,
      keywords: data.matchAnyWord ? [] : data.keywords,
      matchAnyWord: data.matchAnyWord,
      dmTriggerEnabled: data.dmTriggerEnabled,
      dmMessage: data.dmMessage,
      openingDmEnabled: data.openingDmEnabled,
      openingDmMessage: data.openingDmEnabled
        ? data.openingDmMessage || null
        : null,
      openingDmButtonLabel: data.openingDmEnabled
        ? data.openingDmButtonLabel || null
        : null,
      linkButtonLabel: data.linkButtonLabel || null,
      requireFollow: data.requireFollow,
      followPromptMessage: data.requireFollow
        ? data.followPromptMessage || null
        : null,
      followPromptButtonLabel: data.requireFollow
        ? data.followPromptButtonLabel || null
        : null,
      followUpEnabled: data.followUpEnabled,
      followUpMessage: data.followUpEnabled
        ? data.followUpMessage || null
        : null,
      followUpDelayMinutes: data.followUpEnabled
        ? data.followUpDelayMinutes
        : 0,
      publicReplyEnabled: data.publicReplyEnabled,
      publicReplyMessages: data.publicReplyEnabled ? publicReplyList : [],
      publicReplyMessage: data.publicReplyEnabled
        ? publicReplyList[0] ?? data.publicReplyMessage ?? null
        : null,
      isActive: data.isActive,
      wholeWordMatch: data.wholeWordMatch,
      workspaceId,
      instagramAccountId: instagramAccount.id,
      reportShareSlug: generateReportShareSlug(),
      ...(linkCreates.length > 0
        ? { trackedLinks: { create: linkCreates } }
        : {}),
    },
    include: { trackedLinks: true },
  });

  invalidateWorkspaceStats(workspaceId);
  invalidateCampaignsCache(workspaceId);
  return automation;
}
