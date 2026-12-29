import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { InstagramLogo } from "@phosphor-icons/react/dist/ssr";
import AccountUrlFilter from "@/components/account-url-filter";
import ReelScriptsStudio from "@/components/reel-scripts-studio";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getWorkspaceInstagramAccount } from "@/lib/instagram-accounts";
import { loadOverviewData } from "@/lib/server/overview";
import { cn } from "@/lib/utils";
import {
  canManageCampaigns,
  canManageInstagramAccounts,
  getCurrentWorkspaceContext,
} from "@/lib/workspace-access";

export const maxDuration = 60;

function ScriptsSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-96 w-full" />
    </div>
  );
}

export default async function ScriptsPage(props: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  return (
    <div className="space-y-8">
      <Suspense fallback={<ScriptsSkeleton />}>
        <ScriptsContent searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function ScriptsContent({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const context = await getCurrentWorkspaceContext();
  if (!context) redirect("/login");

  const params = await searchParams;
  const selectedAccountId =
    typeof params.instagramAccountId === "string"
      ? params.instagramAccountId
      : "all";
  const mediaId = typeof params.mediaId === "string" ? params.mediaId : null;

  const account = await getWorkspaceInstagramAccount(
    context.workspaceId,
    selectedAccountId === "all" ? null : selectedAccountId
  );

  if (!account) {
    return (
      <Card className="py-14">
        <CardContent className="items-center gap-2 text-center">
          <span className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <InstagramLogo className="size-5" />
          </span>
          <p className="text-sm font-medium text-foreground">
            No Instagram account connected
          </p>
          <p className="max-w-sm text-sm text-muted-foreground">
            Connect an account to save reel scripts and plan the next posts.
          </p>
          {canManageInstagramAccounts(context) && (
            <Link
              href="/api/instagram/connect"
              className={cn(buttonVariants({ variant: "default", size: "sm" }), "mt-2")}
            >
              Connect Instagram
            </Link>
          )}
        </CardContent>
      </Card>
    );
  }

  const { data } = await loadOverviewData({
    workspaceId: context.workspaceId,
    account,
    count: "all",
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Scripts
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Save reel scripts, plan the next posts, and prepare the video and
            cover for @{data.account.username}.
          </p>
        </div>
        {data.accounts.length > 1 && (
          <AccountUrlFilter
            accounts={data.accounts}
            value={selectedAccountId}
          />
        )}
      </div>
      <ReelScriptsStudio
        posts={data.posts}
        accountId={account.id}
        canManage={canManageCampaigns(context)}
        initialMediaId={mediaId}
      />
    </div>
  );
}
