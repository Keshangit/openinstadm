import { NextRequest, NextResponse } from "next/server";
import {
  canManageCampaigns,
  getCurrentWorkspaceContext,
} from "@/lib/workspace-access";
import {
  cancelScheduledPost,
  createScheduledPost,
  listScheduledPosts,
} from "@/lib/calendar/schedule";
import { formatIst, utcToIstParts } from "@/lib/calendar/ist";
import { getSessionInstagramAccount } from "@/lib/instagram-accounts";

function serialize(
  post: Awaited<ReturnType<typeof listScheduledPosts>>[number]
) {
  const parts = utcToIstParts(post.scheduledAt);
  return {
    id: post.id,
    mediaType: post.mediaType,
    mediaUrl: post.mediaUrl,
    coverUrl: post.coverUrl,
    caption: post.caption,
    trialReel: post.trialReel,
    graduationStrategy: post.graduationStrategy,
    scheduledAt: post.scheduledAt.toISOString(),
    scheduledDate: parts.date,
    scheduledTime: parts.time,
    scheduledLabel: formatIst(post.scheduledAt),
    timezone: "Asia/Kolkata",
    status: post.status,
    permalink: post.permalink,
    error: post.error,
    username: post.instagramAccount.username,
  };
}

export async function GET() {
  const context = await getCurrentWorkspaceContext();
  if (!context) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  const account = await getSessionInstagramAccount(context.workspaceId);
  const posts = await listScheduledPosts(context.workspaceId, account?.id ?? null);
  return NextResponse.json({
    success: true,
    data: posts.map(serialize),
    timezone: "Asia/Kolkata",
  });
}

export async function POST(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  if (!canManageCampaigns(context)) {
    return NextResponse.json(
      { success: false, error: "You do not have permission to schedule content" },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const sessionAccount = body.instagramAccountId
      ? null
      : await getSessionInstagramAccount(context.workspaceId);
    const post = await createScheduledPost({
      workspaceId: context.workspaceId,
      instagramAccountId: body.instagramAccountId ?? sessionAccount?.id ?? null,
      mediaType: body.mediaType,
      mediaUrl: body.mediaUrl,
      hostedMediaId: body.hostedMediaId,
      coverUrl: body.coverUrl,
      hostedCoverId: body.hostedCoverId,
      caption: body.caption,
      trialReel: body.trialReel,
      graduationStrategy: body.graduationStrategy,
      shareToFeed: body.shareToFeed,
      date: body.date,
      time: body.time,
    });
    const listed = await listScheduledPosts(context.workspaceId);
    const created = listed.find((item) => item.id === post.id);
    return NextResponse.json(
      { success: true, data: created ? serialize(created) : post },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Could not schedule" },
      { status: 400 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const context = await getCurrentWorkspaceContext();
  if (!context) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  if (!canManageCampaigns(context)) {
    return NextResponse.json(
      { success: false, error: "You do not have permission to cancel scheduled content" },
      { status: 403 }
    );
  }
  const id = request.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ success: false, error: "id is required" }, { status: 400 });
  }
  try {
    await cancelScheduledPost(context.workspaceId, id);
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Could not cancel" },
      { status: 400 }
    );
  }
}
