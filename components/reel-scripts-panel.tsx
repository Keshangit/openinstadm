"use client";

import { useEffect, useMemo, useState } from "react";
import { gooeyToast } from "goey-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { mediaTypeLabel, type ScoredPost } from "@/lib/analytics/post-performance";
import type { ReelTranscriptView } from "@/lib/transcripts/extract";

function isReel(post: ScoredPost): boolean {
  return post.mediaType === "REELS" || post.mediaType === "VIDEO";
}

export default function ReelScriptsPanel({
  posts,
  accountId,
}: {
  posts: ScoredPost[];
  accountId: string;
}) {
  const reels = useMemo(
    () =>
      [...posts]
        .filter(isReel)
        .sort(
          (a, b) =>
            new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
        ),
    [posts]
  );
  const [saved, setSaved] = useState<Record<string, ReelTranscriptView>>({});
  const [selectedId, setSelectedId] = useState<string | null>(reels[0]?.id ?? null);
  const [draft, setDraft] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selected = reels.find((reel) => reel.id === selectedId) ?? reels[0] ?? null;
  const current = selected ? saved[selected.id] ?? null : null;

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ instagramAccountId: accountId });
    fetch(`/api/instagram/transcripts?${params}`, { signal: controller.signal })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok || !payload.success) {
          throw new Error(payload.error ?? "Could not load scripts");
        }
        const rows = (payload.data as ReelTranscriptView[]) ?? [];
        setSaved(Object.fromEntries(rows.map((row) => [row.mediaId, row])));
      })
      .catch((loadError: unknown) => {
        if (controller.signal.aborted) return;
        setError(loadError instanceof Error ? loadError.message : "Could not load scripts");
      });
    return () => controller.abort();
  }, [accountId]);

  useEffect(() => {
    setDraft(current?.script ?? current?.transcript ?? "");
    setError(null);
  }, [current?.mediaId, current?.script, current?.transcript, selected?.id]);

  async function extractScript(refresh = false) {
    if (!selected) return;
    setExtracting(true);
    setError(null);
    try {
      const response = await fetch("/api/instagram/transcripts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mediaId: selected.id,
          instagramAccountId: accountId,
          permalink: selected.permalink,
          refresh,
        }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.success) {
        throw new Error(payload.error ?? "Could not extract the script");
      }
      const row = payload.data as ReelTranscriptView;
      setSaved((prev) => ({ ...prev, [row.mediaId]: row }));
      setDraft(row.script ?? row.transcript ?? "");
      gooeyToast.success(
        row.hasTranscript ? "Script extracted" : row.errorMessage || "No speech found"
      );
    } catch (extractError) {
      const message =
        extractError instanceof Error ? extractError.message : "Could not extract the script";
      setError(message);
      gooeyToast.error(message);
    } finally {
      setExtracting(false);
    }
  }

  async function saveScript() {
    if (!selected) return;
    setSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/instagram/transcripts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mediaId: selected.id,
          instagramAccountId: accountId,
          permalink: selected.permalink,
          script: draft,
        }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.success) {
        throw new Error(payload.error ?? "Could not save the script");
      }
      const row = payload.data as ReelTranscriptView;
      setSaved((prev) => ({ ...prev, [row.mediaId]: row }));
      gooeyToast.success("Script saved");
    } catch (saveError) {
      const message =
        saveError instanceof Error ? saveError.message : "Could not save the script";
      setError(message);
      gooeyToast.error(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Reel scripts</CardTitle>
        <p className="text-sm text-muted-foreground">
          Extract a reel, edit the script, and save it here for content planning.
          A typical extract costs about $0.006 to $0.02.
        </p>
      </CardHeader>
      <CardContent className="grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="max-h-80 space-y-1 overflow-y-auto">
          {reels.length === 0 ? (
            <p className="text-sm text-muted-foreground">No reels in this range</p>
          ) : (
            reels.map((reel) => {
              const row = saved[reel.id];
              const active = selected?.id === reel.id;
              return (
                <button
                  key={reel.id}
                  type="button"
                  onClick={() => setSelectedId(reel.id)}
                  className={`flex w-full items-start justify-between gap-3 rounded-lg border px-3 py-2 text-left ${
                    active ? "border-primary bg-primary/10" : "border-border hover:bg-muted/40"
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">
                      {reel.caption || "Untitled reel"}
                    </span>
                    <span className="mt-1 block text-xs text-muted-foreground">
                      {mediaTypeLabel(reel.mediaType)}
                    </span>
                  </span>
                  <Badge variant={row?.script || row?.hasTranscript ? "success" : "muted"}>
                    {row?.script ? "Saved" : row?.hasTranscript ? "Extracted" : "No script"}
                  </Badge>
                </button>
              );
            })
          )}
        </div>
        <div className="space-y-3">
          {selected ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={extracting}
                  onClick={() => extractScript(Boolean(current?.hasTranscript))}
                >
                  {extracting
                    ? "Extracting…"
                    : current?.hasTranscript
                      ? "Refresh script"
                      : "Extract script"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={saving}
                  onClick={saveScript}
                >
                  {saving ? "Saving…" : "Save script"}
                </Button>
              </div>
              <Textarea
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Extract the spoken script, or write the next reel here."
                className="min-h-48"
              />
              <p className="text-xs text-muted-foreground">
                {error ||
                  current?.errorMessage ||
                  "Saved scripts stay on this page so you can rewrite them before the next post."}
              </p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Select a reel to plan its script.</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
