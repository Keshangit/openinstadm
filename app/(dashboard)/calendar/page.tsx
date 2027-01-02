import { Suspense } from "react";
import { redirect } from "next/navigation";
import ContentCalendar from "@/components/content-calendar";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentWorkspaceContext } from "@/lib/workspace-access";
import { getSessionInstagramAccount } from "@/lib/instagram-accounts";
import { canManageCampaigns } from "@/lib/workspace-access";

function CalendarSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-96 w-full" />
    </div>
  );
}

export default function CalendarPage() {
  return (
    <Suspense fallback={<CalendarSkeleton />}>
      <CalendarContent />
    </Suspense>
  );
}

async function CalendarContent() {
  const context = await getCurrentWorkspaceContext();
  if (!context) redirect("/login");
  const account = await getSessionInstagramAccount(context.workspaceId);
  return (
    <ContentCalendar
      accounts={
        account
          ? [{ id: account.id, username: account.username }]
          : []
      }
      canManage={canManageCampaigns(context)}
    />
  );
}
