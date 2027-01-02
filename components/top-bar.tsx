"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { CaretDown, SignOut } from "@phosphor-icons/react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { ModeToggle } from "./theme-toggle";
import { canManageInstagramAccounts, useWorkspaceContext } from "@/lib/workspace-context";
import { clearPersistedQueryCache } from "@/lib/query/indexeddb";

const pageTitles: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/campaigns": "Campaigns",
  "/campaigns/new": "New Campaign",
  "/automations": "Campaigns",
  "/automations/new": "New Campaign",
  "/logs": "DM Logs",
  "/settings": "Settings",
  "/diagnostics": "Diagnostics",
  "/overview": "Overview",
  "/analytics": "Analytics",
  "/scripts": "Scripts",
  "/calendar": "Calendar",
  "/inbox": "Inbox",
};

interface TopBarProps {
  instagramAccounts: Array<{ id: string; username: string }>;
  selectedInstagramAccountId: string | null;
  instagramUsername: string | null;
}

export default function TopBar({
  instagramAccounts,
  selectedInstagramAccountId,
  instagramUsername,
}: TopBarProps) {
  const pathname = usePathname();
  const title = pageTitles[pathname] ?? "Dashboard";
  const canManageAccounts = canManageInstagramAccounts(useWorkspaceContext());
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [switchOpen, setSwitchOpen] = useState(false);
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [switchError, setSwitchError] = useState<string | null>(null);

  async function confirmSignOut() {
    setIsSigningOut(true);
    await signOut({ callbackUrl: "/login" });
  }

  async function switchAccount(instagramAccountId: string) {
    if (instagramAccountId === selectedInstagramAccountId) {
      setSwitchOpen(false);
      return;
    }
    setSwitchingId(instagramAccountId);
    setSwitchError(null);
    try {
      const response = await fetch("/api/instagram/accounts/select", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ instagramAccountId }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.success) {
        throw new Error(payload.error ?? "Could not switch account");
      }
      setSwitchOpen(false);
      await clearPersistedQueryCache();
      window.location.reload();
    } catch (error) {
      setSwitchError(
        error instanceof Error ? error.message : "Could not switch account"
      );
    } finally {
      setSwitchingId(null);
    }
  }

  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b bg-background px-4 transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12 lg:px-4 sticky top-0 w-full z-80">
      <div className="flex items-center gap-2 justify-center">
        <SidebarTrigger className="-ml-1" />
        <Separator
          orientation="vertical"
          className="mr-2 data-[orientation=vertical]:h-4"
        />
        <h1 className="text-sm font-semibold sm:text-base">{title}</h1>
      </div>

      <div className="ml-auto flex items-center gap-2 sm:gap-3">
        {instagramAccounts.length > 0 ? (
          <button
            type="button"
            onClick={() => {
              if (instagramAccounts.length < 2) return;
              setSwitchError(null);
              setSwitchOpen(true);
            }}
            className="inline-flex max-w-44 shrink-0 items-center gap-1 truncate text-sm font-semibold tracking-tight"
            aria-label="Switch Instagram account"
          >
            <span className="truncate bg-linear-to-tl from-fuchsia-500 via-red-600 to-orange-400 bg-clip-text text-transparent dark:brightness-135">
              @{instagramUsername}
            </span>
            {instagramAccounts.length > 1 && (
              <CaretDown className="size-3.5 text-muted-foreground" />
            )}
          </button>
        ) : canManageAccounts ? (
          <a
            href="/api/instagram/connect"
            className={cn(
              buttonVariants({ variant: "default", size: "sm" }),
              "shrink-0 whitespace-nowrap",
            )}
          >
            <span className="sm:hidden">Connect</span>
            <span className="hidden sm:inline">Connect Instagram</span>
          </a>
        ) : null}
        <ModeToggle />
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => setSignOutOpen(true)}
          aria-label="Sign out"
          title="Sign out"
        >
          <SignOut className="text-muted-foreground" />
        </Button>
      </div>

      <Dialog
        open={switchOpen}
        onOpenChange={(open) => {
          if (!switchingId) setSwitchOpen(open);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Switch Instagram account</DialogTitle>
            <DialogDescription>
              The selected account stays active for this session until you
              switch again.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {instagramAccounts.map((account) => {
              const selected = account.id === selectedInstagramAccountId;
              return (
                <button
                  key={account.id}
                  type="button"
                  disabled={Boolean(switchingId)}
                  onClick={() => void switchAccount(account.id)}
                  className={cn(
                    "flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-sm",
                    selected
                      ? "border-primary bg-primary/10"
                      : "border-border hover:bg-muted/40"
                  )}
                >
                  <span className="font-medium">@{account.username}</span>
                  <span className="text-xs text-muted-foreground">
                    {switchingId === account.id
                      ? "Switching…"
                      : selected
                        ? "Selected"
                        : "Switch"}
                  </span>
                </button>
              );
            })}
          </div>
          {switchError && (
            <p className="text-sm text-destructive">{switchError}</p>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={signOutOpen}
        onOpenChange={(open) => {
          if (!isSigningOut) setSignOutOpen(open);
        }}
      >
        <DialogContent showCloseButton={!isSigningOut}>
          <DialogHeader>
            <DialogTitle>Sign out?</DialogTitle>
            <DialogDescription>
              You will return to the sign-in page. Your campaigns and account
              data will stay unchanged.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setSignOutOpen(false)}
              disabled={isSigningOut}
            >
              Stay signed in
            </Button>
            <Button
              type="button"
              onClick={() => void confirmSignOut()}
              disabled={isSigningOut}
            >
              {isSigningOut ? "Signing out..." : "Sign out"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </header>
  );
}
