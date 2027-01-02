import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { InstagramLogo } from "@phosphor-icons/react/dist/ssr";
import ReelScriptsStudio from "@/components/reel-scripts-studio";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getSessionInstagramAccount } from "@/lib/instagram-accounts";
import { getApifyToken } from "@/lib/apify/transcript-actor";
import { cn } from "@/lib/utils";
import {
  canManageCampaigns,
  canManageInstagramAccounts,
  getCurrentWorkspaceContext,
} from "@/lib/workspace-access";

function ScriptsSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-96 w-full" />
    </div>
  );
}

export default async function ScriptsPage() {
  return (
    <div className="space-y-8">
      <Suspense fallback={<ScriptsSkeleton />}>
        <ScriptsContent />
      </Suspense>
    </div>
  );
}

async function ScriptsContent() {
  const context = await getCurrentWorkspaceContext();
  if (!context) redirect("/login");

  const account = await getSessionInstagramAccount(context.workspaceId);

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
            Connect an account to extract inspiration scripts and rewrite them.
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

  return (
    <div className="space-y-6">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Scripts
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Extract a script from an inspiration reel, then rewrite it for @
          {account.username}.
        </p>
      </div>
      <ReelScriptsStudio
        accountId={account.id}
        canManage={canManageCampaigns(context)}
        extractorReady={Boolean(getApifyToken())}
      />
    </div>
  );
}
