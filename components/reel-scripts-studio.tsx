"use client";

import { useEffect, useMemo, useState } from "react";
import { gooeyToast } from "goey-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { OverviewPost } from "@/lib/server/overview";
import type { ContentScriptView } from "@/lib/scripts/content-scripts";
import type { ReelTranscriptView } from "@/lib/transcripts/extract";

function isReel(post: OverviewPost): boolean {
  return post.mediaType === "REELS" || post.mediaType === "VIDEO";
}

function todayIst(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export default function ReelScriptsStudio({
  posts,
  accountId,
  canManage,
  initialMediaId,
}: {
  posts: OverviewPost[];
  accountId: string;
  canManage: boolean;
  initialMediaId?: string | null;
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
  const [scripts, setScripts] = useState<ContentScriptView[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [script, setScript] = useState("");
  const [caption, setCaption] = useState("");
  const [plannedDate, setPlannedDate] = useState(todayIst());
  const [plannedTime, setPlannedTime] = useState("18:30");
  const [hostedMediaId, setHostedMediaId] = useState<string | null>(null);
  const [hostedCoverId, setHostedCoverId] = useState<string | null>(null);
  const [trialReel, setTrialReel] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [scheduling, setScheduling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selected = scripts.find((item) => item.id === selectedId) ?? null;
  const selectedReel = selected?.mediaId
    ? reels.find((reel) => reel.id === selected.mediaId) ?? null
    : null;

  function applyScript(row: ContentScriptView) {
    setSelectedId(row.id);
    setTitle(row.title);
    setScript(row.script);
    setCaption(row.caption ?? "");
    setPlannedDate(row.plannedDate ?? todayIst());
    setPlannedTime(row.plannedTime ?? "18:30");
    setHostedMediaId(row.hostedMediaId);
    setHostedCoverId(row.hostedCoverId);
    setError(null);
  }

  async function loadScripts(preferMediaId?: string | null) {
    const params = new URLSearchParams({ instagramAccountId: accountId });
    const response = await fetch(`/api/scripts?${params}`);
    const payload = await response.json();
    if (!response.ok || !payload.success) {
      throw new Error(payload.error ?? "Could not load scripts");
    }
    const rows = (payload.data as ContentScriptView[]) ?? [];
    setScripts(rows);
    const preferred =
      (preferMediaId
        ? rows.find((row) => row.mediaId === preferMediaId)
        : null) ??
      rows.find((row) => row.id === selectedId) ??
      rows[0] ??
      null;
    if (preferred) applyScript(preferred);
    return rows;
  }

  useEffect(() => {
    void loadScripts(initialMediaId).catch((loadError: unknown) => {
      setError(loadError instanceof Error ? loadError.message : "Could not load scripts");
    });
    // Load once for this account. Later refreshes happen after save/create.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountId, initialMediaId]);

  async function createDraft(fromReel?: OverviewPost) {
    const response = await fetch("/api/scripts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        instagramAccountId: accountId,
        title: fromReel?.caption?.slice(0, 80) || "Untitled script",
        mediaId: fromReel?.id,
        permalink: fromReel?.permalink,
        caption: fromReel?.caption ?? "",
      }),
    });
    const payload = await response.json();
    if (!response.ok || !payload.success) {
      throw new Error(payload.error ?? "Could not create the script");
    }
    const row = payload.data as ContentScriptView;
    setScripts((prev) => [row, ...prev.filter((item) => item.id !== row.id)]);
    applyScript(row);
    return row;
  }

  async function openReel(reel: OverviewPost) {
    try {
      const existing = scripts.find((item) => item.mediaId === reel.id);
      const row = existing ?? (await createDraft(reel));
      applyScript(row);
      if (!row.script) {
        const params = new URLSearchParams({
          mediaId: reel.id,
          instagramAccountId: accountId,
        });
        const response = await fetch(`/api/instagram/transcripts?${params}`);
        const payload = await response.json();
        const transcript = payload.data as ReelTranscriptView | null;
        if (transcript?.script || transcript?.transcript) {
          setScript(transcript.script ?? transcript.transcript ?? "");
        }
      }
    } catch (openError) {
      const message =
        openError instanceof Error ? openError.message : "Could not open that reel";
      setError(message);
      gooeyToast.error(message);
    }
  }

  async function saveScript() {
    if (!selected) return false;
    setSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/scripts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selected.id,
          title,
          script,
          caption,
          plannedDate,
          plannedTime,
          hostedMediaId,
          hostedCoverId,
        }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.success) {
        throw new Error(payload.error ?? "Could not save the script");
      }
      const row = payload.data as ContentScriptView;
      setScripts((prev) => prev.map((item) => (item.id === row.id ? row : item)));
      applyScript(row);
      if (row.mediaId) {
        await fetch("/api/instagram/transcripts", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mediaId: row.mediaId,
            instagramAccountId: accountId,
            permalink: row.permalink,
            script,
          }),
        });
      }
      gooeyToast.success("Script saved");
      return true;
    } catch (saveError) {
      const message =
        saveError instanceof Error ? saveError.message : "Could not save the script";
      setError(message);
      gooeyToast.error(message);
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function extractScript(refresh = false) {
    if (!selected?.mediaId) return;
    setExtracting(true);
    setError(null);
    try {
      const response = await fetch("/api/instagram/transcripts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mediaId: selected.mediaId,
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
      const nextScript = row.script ?? row.transcript ?? "";
      setScript(nextScript);
      gooeyToast.success(
        row.hasTranscript ? "Script extracted" : row.errorMessage || "No speech found"
      );
    } catch (extractError) {
      const message =
        extractError instanceof Error
          ? extractError.message
          : "Could not extract the script";
      setError(message);
      gooeyToast.error(message);
    } finally {
      setExtracting(false);
    }
  }

  async function uploadFile(file: File, kind: "media" | "cover") {
    const form = new FormData();
    form.set("file", file);
    form.set("kind", kind);
    const response = await fetch("/api/calendar/media", {
      method: "POST",
      body: form,
    });
    const payload = await response.json();
    if (!response.ok || !payload.success) {
      throw new Error(payload.error ?? "Upload failed");
    }
    if (kind === "cover") {
      setHostedCoverId(payload.data.id as string);
      gooeyToast.success("Cover photo uploaded");
      return;
    }
    setHostedMediaId(payload.data.id as string);
    gooeyToast.success("Video uploaded");
  }

  async function scheduleReel() {
    if (!selected) return;
    if (!hostedMediaId) {
      gooeyToast.error("Upload the reel video before scheduling");
      return;
    }
    setScheduling(true);
    try {
      const saved = await saveScript();
      if (!saved) return;
      const response = await fetch("/api/calendar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instagramAccountId: accountId,
          mediaType: "REELS",
          hostedMediaId,
          hostedCoverId: hostedCoverId || undefined,
          caption,
          trialReel,
          date: plannedDate,
          time: plannedTime,
        }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.success) {
        throw new Error(payload.error ?? "Could not schedule the reel");
      }
      gooeyToast.success("Reel scheduled");
    } catch (scheduleError) {
      const message =
        scheduleError instanceof Error
          ? scheduleError.message
          : "Could not schedule the reel";
      setError(message);
      gooeyToast.error(message);
    } finally {
      setScheduling(false);
    }
  }

  async function removeScript() {
    if (!selected) return;
    const response = await fetch(`/api/scripts?id=${selected.id}`, {
      method: "DELETE",
    });
    const payload = await response.json();
    if (!response.ok || !payload.success) {
      gooeyToast.error(payload.error ?? "Could not delete the script");
      return;
    }
    const remaining = scripts.filter((item) => item.id !== selected.id);
    setScripts(remaining);
    if (remaining[0]) applyScript(remaining[0]);
    else {
      setSelectedId(null);
      setTitle("");
      setScript("");
      setCaption("");
    }
    gooeyToast.success("Script deleted");
  }

  const drafts = scripts.filter((item) => !item.mediaId);
  const posted = scripts.filter((item) => item.mediaId);

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
      <div className="space-y-4">
        <Card>
          <CardContent className="gap-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium">Drafts</p>
              <Button
                type="button"
                size="sm"
                onClick={() =>
                  void createDraft().catch((createError: unknown) => {
                    gooeyToast.error(
                      createError instanceof Error
                        ? createError.message
                        : "Could not create the script"
                    );
                  })
                }
              >
                New script
              </Button>
            </div>
            {drafts.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Start a new script to plan the next reel.
              </p>
            ) : (
              drafts.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => applyScript(item)}
                  className={`flex w-full items-start justify-between gap-3 rounded-lg border px-3 py-2 text-left ${
                    selectedId === item.id
                      ? "border-primary bg-primary/10"
                      : "border-border hover:bg-muted/40"
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{item.title}</span>
                    <span className="mt-1 block text-xs text-muted-foreground">
                      {item.plannedDate
                        ? `${item.plannedDate} ${item.plannedTime ?? ""} IST`
                        : "No date yet"}
                    </span>
                  </span>
                  <Badge variant={item.script ? "success" : "muted"}>
                    {item.script ? "Saved" : "Empty"}
                  </Badge>
                </button>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="gap-3">
            <p className="text-sm font-medium">Posted reels</p>
            {reels.length === 0 ? (
              <p className="text-sm text-muted-foreground">No posted reels yet</p>
            ) : (
              reels.map((reel) => {
                const saved = posted.find((item) => item.mediaId === reel.id);
                return (
                  <button
                    key={reel.id}
                    type="button"
                    onClick={() => void openReel(reel)}
                    className={`flex w-full items-start justify-between gap-3 rounded-lg border px-3 py-2 text-left ${
                      selected?.mediaId === reel.id
                        ? "border-primary bg-primary/10"
                        : "border-border hover:bg-muted/40"
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">
                        {reel.caption || "Untitled reel"}
                      </span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {new Date(reel.timestamp).toLocaleDateString()}
                      </span>
                    </span>
                    <Badge variant={saved?.script ? "success" : "muted"}>
                      {saved?.script ? "Saved" : "Open"}
                    </Badge>
                  </button>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="gap-3">
          {selected ? (
            <>
              <Input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Script title"
              />
              <Textarea
                value={script}
                onChange={(event) => setScript(event.target.value)}
                placeholder="Write or extract the spoken script here."
                className="min-h-56"
              />
              <Textarea
                value={caption}
                onChange={(event) => setCaption(event.target.value)}
                placeholder="Instagram caption"
                className="min-h-24"
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  type="date"
                  value={plannedDate}
                  onChange={(event) => setPlannedDate(event.target.value)}
                />
                <Input
                  type="time"
                  value={plannedTime}
                  onChange={(event) => setPlannedTime(event.target.value)}
                />
              </div>
              {canManage && !selected.mediaId && (
                <>
                  <Input
                    type="file"
                    accept="video/mp4,video/quicktime"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) {
                        void uploadFile(file, "media").catch((uploadError: unknown) => {
                          gooeyToast.error(
                            uploadError instanceof Error
                              ? uploadError.message
                              : "Video upload failed"
                          );
                        });
                      }
                    }}
                  />
                  {hostedMediaId && (
                    <p className="text-xs text-muted-foreground">Video ready</p>
                  )}
                  <Input
                    type="file"
                    accept="image/jpeg"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) {
                        void uploadFile(file, "cover").catch((uploadError: unknown) => {
                          gooeyToast.error(
                            uploadError instanceof Error
                              ? uploadError.message
                              : "Cover upload failed"
                          );
                        });
                      }
                    }}
                  />
                  <p className="text-xs text-muted-foreground">
                    Optional JPEG cover, 8 MB max. Planned times are IST.
                  </p>
                  {hostedCoverId && (
                    <p className="text-xs text-muted-foreground">Cover photo ready</p>
                  )}
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={trialReel}
                      onChange={(event) => setTrialReel(event.target.checked)}
                    />
                    Schedule as trial reel
                  </label>
                </>
              )}
              <div className="flex flex-wrap gap-2">
                {selected.mediaId && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={extracting}
                    onClick={() => void extractScript(Boolean(script))}
                  >
                    {extracting ? "Extracting…" : "Extract script"}
                  </Button>
                )}
                <Button type="button" disabled={saving} onClick={() => void saveScript()}>
                  {saving ? "Saving…" : "Save script"}
                </Button>
                {canManage && !selected.mediaId && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={scheduling}
                    onClick={() => void scheduleReel()}
                  >
                    {scheduling ? "Scheduling…" : "Schedule reel"}
                  </Button>
                )}
                <Button type="button" variant="outline" onClick={() => void removeScript()}>
                  Delete
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                {error ||
                  (selectedReel
                    ? "This script is linked to a posted reel. Extract, rewrite, and save it here."
                    : "Save the script, caption, and planned IST time, then upload the video and cover to schedule it.")}
              </p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              Create a new script or open a posted reel to start planning.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
