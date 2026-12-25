import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { generateTrackedLinkSlug } from "@/lib/tracking/server";
import {
  getCampaignDetail,
  getCampaignList,
  getCampaignUsedPosts,
  invalidateCampaignsCache,
} from "@/lib/server/automations";
import { invalidateWorkspaceStats } from "@/lib/server/stats";
import { createAutomationSchema } from "@/lib/campaigns/schema";
import { createCampaignForWorkspace } from "@/lib/campaigns/create";
import {
  canManageCampaigns,
  getCurrentWorkspaceContext,
  getCurrentWorkspaceId
} from "@/lib/workspace-access";

// The dashboard's server-side stats cache is keyed per workspace. Any write
// that changes the campaign list or toggle state must drop those entries, or
// the next navigation would serve counts up to 30s stale.
// (invalidateWorkspaceStats lives next to the cache key in lib/server/stats.ts)

// This list is read-your-writes (created/imported campaigns must show up
// immediately), so never cache it at the route or CDN layer. The GET handler
// stays request-time dynamic under cacheComponents: it reads auth cookies and
// performs database queries, both of which terminate prerendering.

const updateAutomationSchema = z
  .object({
    name: z.string().min(1).max(100).optional(),
    goal: z.string().min(1).max(120).optional().nullable(),
    postId: z.string().min(1).optional().nullable(),
    postUrl: z.string().url().optional().nullable(),
    pendingNextReel: z.boolean().optional(),
    matchAnyPost: z.boolean().optional(),
    keywords: z.array(z.string().min(1).max(50)).max(10).optional(),
    matchAnyWord: z.boolean().optional(),
    dmTriggerEnabled: z.boolean().optional(),
    dmMessage: z.string().min(1).max(1000).optional(),
    openingDmEnabled: z.boolean().optional(),
    openingDmMessage: z.string().max(1000).optional().nullable(),
    openingDmButtonLabel: z.string().max(64).optional().nullable(),
    linkButtonLabel: z.string().max(20).optional().nullable(),
    requireFollow: z.boolean().optional(),
    followPromptMessage: z.string().max(1000).optional().nullable(),
    followPromptButtonLabel: z.string().max(20).optional().nullable(),
    followUpEnabled: z.boolean().optional(),
    followUpMessage: z.string().max(1000).optional().nullable(),
    followUpDelayMinutes: z.number().int().min(0).max(1440).optional(),
    publicReplyEnabled: z.boolean().optional(),
    publicReplyMessage: z.string().max(1000).optional().nullable(),
    publicReplyMessages: z.array(z.string().max(1000)).max(10).optional(),
    isActive: z.boolean().optional(),
    wholeWordMatch: z.boolean().optional(),
    reportShareEnabled: z.boolean().optional(),
    // Empty string clears the tracked link; a URL updates/creates it; undefined
    // leaves it unchanged.
    trackedDestinationUrl: z
      .union([z.string().url(), z.literal("")])
      .optional()
      .nullable(),
    // Same semantics for the optional second tracked link / DM button.
    secondaryDestinationUrl: z
      .union([z.string().url(), z.literal("")])
      .optional()
      .nullable(),
    secondaryButtonLabel: z.string().max(20).optional().nullable(),
  })
  .refine(
    (d) =>
      d.openingDmEnabled !== true ||
      (Boolean(d.openingDmMessage?.trim()) &&
        Boolean(d.openingDmButtonLabel?.trim()) ||
        (d.openingDmMessage === undefined && d.openingDmButtonLabel === undefined)),
    {
      message: "Opening DM needs a message and a button label",
      path: ["openingDmMessage"],
    }
  )
  .refine(
    (d) =>
      d.followUpEnabled !== true ||
      Boolean(d.followUpMessage?.trim()) ||
      d.followUpMessage === undefined,
    {
      message: "Follow-up needs a message when enabled",
      path: ["followUpMessage"],
    }
  );

export async function GET(request: NextRequest) {
  const workspaceId = await getCurrentWorkspaceId();
  if (!workspaceId) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }
  const id = request.nextUrl.searchParams.get("id");
  if (id) {
    const campaign = await getCampaignDetail(workspaceId, id);
    if (!campaign) {
      return NextResponse.json(
        { success: false, error: "Campaign not found" },
        { status: 404 }
      );
    }
    return NextResponse.json(
      { success: true, data: campaign },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const fields = request.nextUrl.searchParams.get("fields");
  const instagramAccountId =
    request.nextUrl.searchParams.get("instagramAccountId");

  if (fields === "used-posts") {
    const data = await getCampaignUsedPosts(workspaceId, instagramAccountId);
    return NextResponse.json(
      { success: true, data },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const data = await getCampaignList(workspaceId, instagramAccountId);

  return NextResponse.json(
    {
      success: true,
      data,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  if (!canManageCampaigns(context)) {
    return NextResponse.json(
      { success: false, error: "You do not have permission to create campaigns" },
      { status: 403 }
    );
  }

  const workspaceId = context.workspaceId;

  const body = await request.json();
  const parsed = createAutomationSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        error: "Invalid input",
        details: parsed.error.flatten(),
      },
      { status: 400 }
    );
  }

  try {
    const automation = await createCampaignForWorkspace(
      workspaceId,
      parsed.data
    );
    return NextResponse.json(
      { success: true, data: automation },
      { status: 201 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not create campaign";
    return NextResponse.json({ success: false, error: message }, { status: 400 });
  }
}

export async function PATCH(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  if (!canManageCampaigns(context)) {
    return NextResponse.json(
      { success: false, error: "You do not have permission to update campaigns" },
      { status: 403 }
    );
  }

  const workspaceId = context.workspaceId;

  const automationId = request.nextUrl.searchParams.get("id");
  if (!automationId) {
    return NextResponse.json(
      { success: false, error: "Missing campaign ID" },
      { status: 400 }
    );
  }

  const body = await request.json();
  const parsed = updateAutomationSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        error: "Invalid input",
        details: parsed.error.flatten(),
      },
      { status: 400 }
    );
  }

  const existing = await prisma.automation.findFirst({
    where: { id: automationId, workspaceId },
  });

  if (!existing) {
    return NextResponse.json(
      { success: false, error: "Campaign not found" },
      { status: 404 }
    );
  }

  const {
    trackedDestinationUrl,
    secondaryDestinationUrl,
    secondaryButtonLabel,
    ...automationData
  } = parsed.data;

  // Keep dependent fields consistent: any-word clears keywords; a disabled
  // opening DM clears its message and button.
  if (automationData.matchAnyWord === true) automationData.keywords = [];
  if (automationData.openingDmEnabled === false) {
    automationData.openingDmMessage = null;
    automationData.openingDmButtonLabel = null;
  }
  if (automationData.requireFollow === false) {
    automationData.followPromptMessage = null;
    automationData.followPromptButtonLabel = null;
  }
  if (automationData.followUpEnabled === false) {
    automationData.followUpMessage = null;
    automationData.followUpDelayMinutes = 0;
  }
  // Any-post / next-reel campaigns carry no specific post.
  if (automationData.matchAnyPost === true || automationData.pendingNextReel === true) {
    automationData.postId = null;
    automationData.postUrl = null;
  }
  // Keep the public-reply variations list and the legacy single field in sync.
  if (automationData.publicReplyMessages !== undefined) {
    const list = automationData.publicReplyMessages
      .map((m) => m.trim())
      .filter(Boolean);
    automationData.publicReplyMessages = list;
    automationData.publicReplyMessage = list[0] ?? null;
  }
  if (automationData.publicReplyEnabled === false) {
    automationData.publicReplyMessages = [];
    automationData.publicReplyMessage = null;
  }

  const updated = await prisma.automation.update({
    where: { id: automationId },
    data: automationData,
  });

  invalidateWorkspaceStats(workspaceId);
  invalidateCampaignsCache(workspaceId);

  // Update, create, or clear the campaign's primary tracked link when a
  // destination URL was supplied. `undefined` means "leave it alone".
  if (trackedDestinationUrl !== undefined && trackedDestinationUrl !== null) {
    const primaryLink = await prisma.trackedLink.findFirst({
      where: { automationId },
      orderBy: { createdAt: "asc" },
    });

    if (trackedDestinationUrl === "") {
      if (primaryLink) {
        await prisma.trackedLink.delete({ where: { id: primaryLink.id } });
      }
    } else if (primaryLink) {
      await prisma.trackedLink.update({
        where: { id: primaryLink.id },
        data: { destinationUrl: trackedDestinationUrl },
      });
    } else {
      await prisma.trackedLink.create({
        data: {
          workspaceId,
          automationId,
          slug: generateTrackedLinkSlug(),
          label: "Primary campaign link",
          destinationUrl: trackedDestinationUrl,
        },
      });
    }
  }

  // Update, create, or clear the campaign's second tracked link. It is always
  // the link at index [1] (ordered by createdAt), and its `label` holds the
  // second button's title.
  if (secondaryDestinationUrl !== undefined && secondaryDestinationUrl !== null) {
    const links = await prisma.trackedLink.findMany({
      where: { automationId },
      orderBy: { createdAt: "asc" },
    });
    const secondaryLink = links[1];
    const secondaryLabel = secondaryButtonLabel?.trim() || "Open link";

    if (secondaryDestinationUrl === "") {
      if (secondaryLink) {
        await prisma.trackedLink.delete({ where: { id: secondaryLink.id } });
      }
    } else if (secondaryLink) {
      await prisma.trackedLink.update({
        where: { id: secondaryLink.id },
        data: { destinationUrl: secondaryDestinationUrl, label: secondaryLabel },
      });
    } else {
      await prisma.trackedLink.create({
        data: {
          workspaceId,
          automationId,
          slug: generateTrackedLinkSlug(),
          label: secondaryLabel,
          destinationUrl: secondaryDestinationUrl,
        },
      });
    }
  }

  return NextResponse.json({ success: true, data: updated });
}

export async function DELETE(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  if (!canManageCampaigns(context)) {
    return NextResponse.json(
      { success: false, error: "You do not have permission to delete campaigns" },
      { status: 403 }
    );
  }

  const workspaceId = context.workspaceId;

  const automationId = request.nextUrl.searchParams.get("id");
  if (!automationId) {
    return NextResponse.json(
      { success: false, error: "Missing campaign ID" },
      { status: 400 }
    );
  }

  const existing = await prisma.automation.findFirst({
    where: { id: automationId, workspaceId },
  });

  if (!existing) {
    return NextResponse.json(
      { success: false, error: "Campaign not found" },
      { status: 404 }
    );
  }

  await prisma.automation.delete({ where: { id: automationId } });

  invalidateWorkspaceStats(workspaceId);
  invalidateCampaignsCache(workspaceId);

  return NextResponse.json({ success: true, data: { deleted: true } });
}
