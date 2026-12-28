import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { InstagramLogo, WarningCircle } from "@phosphor-icons/react/dist/ssr";
import AccountUrlFilter from "@/components/account-url-filter";
import AnalyticsDashboard from "@/components/analytics-dashboard";
import OverviewRangeSelect from "@/components/overview-range-select";
import OverviewRefresh from "@/components/overview-refresh";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getWorkspaceInstagramAccount } from "@/lib/instagram-accounts";
import { loadAccountDailyViews } from "@/lib/analytics/account-views";
import { loadOverviewData, parseOverviewCount } from "@/lib/server/overview";
import { formatTimeAgo } from "@/lib/utils/time";
import { cn } from "@/lib/utils";
import {
  canManageInstagramAccounts,
  getCurrentWorkspaceContext,
} from "@/lib/workspace-access";

export const maxDuration = 90;

function AnalyticsSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <Skeleton className="h-8 w-48" />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[...Array(4)].map((_, i) => (
          <Skeleton key={i} className="h-24 w-full" />
        ))}
      </div>
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

export default async function AnalyticsPage(props: PageProps<"/analytics">) {
  return (
    <div className="space-y-8">
      <Suspense fallback={<AnalyticsSkeleton />}>
        <AnalyticsContent searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function AnalyticsContent({
  searchParams,
}: {
  searchParams: PageProps<"/analytics">["searchParams"];
}) {
  const context = await getCurrentWorkspaceContext();
  if (!context) redirect("/login");

  const params = await searchParams;
  const selectedAccountId =
    typeof params.instagramAccountId === "string"
      ? params.instagramAccountId
      : "all";
  const countParam = typeof params.count === "string" ? params.count : "all";
  const count = parseOverviewCount(countParam);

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
            Connect an account to score every post and see lifetime performance.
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

  const { data, snapshot } = await loadOverviewData({
    workspaceId: context.workspaceId,
    account,
    count,
  });
  const dailyViews = await loadAccountDailyViews({
    account,
    posts: data.posts,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Analytics
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Post-by-post lifetime performance for @{data.account.username}
            {data.truncated ? ` (capped at ${data.totals.posts} posts)` : ""}
          </p>
          <p className="mt-2 text-xs text-muted-foreground/70">
            Last refreshed {formatTimeAgo(snapshot.fetchedAt)}. Scores compare
            each post with others of the same format.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
          <OverviewRefresh
            selectedAccountId={selectedAccountId}
            count={data.requestedCount}
          />
          <OverviewRangeSelect value={countParam} />
          {data.accounts.length > 1 && (
            <AccountUrlFilter
              accounts={data.accounts}
              value={selectedAccountId}
            />
          )}
        </div>
      </div>

      {!data.insightsAvailable && (
        <Alert className="border-warning/30 bg-warning/5">
          <WarningCircle weight="fill" className="text-warning" />
          <AlertTitle>Insights permission missing</AlertTitle>
          <AlertDescription>
            Views, reach, saves and shares need the insights permission.
            Reconnect Instagram to score posts on lifetime reach, not just likes
            and comments.
          </AlertDescription>
          <Link
            href="/api/instagram/connect"
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
          >
            Reconnect Instagram
          </Link>
        </Alert>
      )}

      <AnalyticsDashboard
        posts={data.posts}
        accountId={account.id}
        dailyViews={dailyViews}
      />
    </div>
  );
}
