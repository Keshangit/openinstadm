"use client";

import { useEffect, useState } from "react";
import { gooeyToast } from "goey-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ContentScriptView } from "@/lib/scripts/content-scripts";

function todayIst(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export default function ReelScriptsStudio({
  accountId,
  canManage,
  extractorReady,
}: {
  accountId: string;
  canManage: boolean;
  extractorReady: boolean;
}) {
  const [scripts, setScripts] = useState<ContentScriptView[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [inspirationUrl, setInspirationUrl] = useState("");
  const [title, setTitle] = useState("");
  const [sourceScript, setSourceScript] = useState("");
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

  function applyScript(row: ContentScriptView) {
    setSelectedId(row.id);
    setTitle(row.title);
    setSourceScript(row.sourceScript ?? "");
    setScript(row.script);
    setCaption(row.caption ?? "");
    setPlannedDate(row.plannedDate ?? todayIst());
    setPlannedTime(row.plannedTime ?? "18:30");
    setHostedMediaId(row.hostedMediaId);
    setHostedCoverId(row.hostedCoverId);
    setInspirationUrl(row.permalink ?? "");
    setError(null);
  }

  async function loadScripts() {
    const params = new URLSearchParams({ instagramAccountId: accountId });
    const response = await fetch(`/api/scripts?${params}`);
    const payload = await response.json();
    if (!response.ok || !payload.success) {
      throw new Error(payload.error ?? "Could not load scripts");
    }
    const rows = (payload.data as ContentScriptView[]) ?? [];
    setScripts(rows);
    const preferred = rows.find((row) => row.id === selectedId) ?? rows[0] ?? null;
    if (preferred) applyScript(preferred);
  }

  useEffect(() => {
    void loadScripts().catch((loadError: unknown) => {
      setError(loadError instanceof Error ? loadError.message : "Could not load scripts");
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountId]);

  async function extractInspiration() {
    setExtracting(true);
    setError(null);
    try {
      const response = await fetch("/api/scripts/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: inspirationUrl,
          instagramAccountId: accountId,
        }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.success) {
        throw new Error(payload.error ?? "Could not extract the script");
      }
      const row = payload.data as ContentScriptView;
      setScripts((prev) => [row, ...prev.filter((item) => item.id !== row.id)]);
      applyScript(row);
      gooeyToast.success("Inspiration script extracted");
    } catch (extractError) {
      const message =
        extractError instanceof Error ? extractError.message : "Could not extract the script";
      setError(message);
      gooeyToast.error(message);
    } finally {
      setExtracting(false);
    }
  }

  async function createDraft() {
    const response = await fetch("/api/scripts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        instagramAccountId: accountId,
        title: "Untitled script",
      }),
    });
    const payload = await response.json();
    if (!response.ok || !payload.success) {
      throw new Error(payload.error ?? "Could not create the script");
    }
    const row = payload.data as ContentScriptView;
    setScripts((prev) => [row, ...prev.filter((item) => item.id !== row.id)]);
    applyScript(row);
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
    const response = await fetch(`/api/scripts?id=${selected.id}`, { method: "DELETE" });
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
      setSourceScript("");
      setScript("");
      setCaption("");
      setInspirationUrl("");
    }
    gooeyToast.success("Script deleted");
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="gap-3">
          <p className="text-sm font-medium">Inspiration reel</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              value={inspirationUrl}
              onChange={(event) => setInspirationUrl(event.target.value)}
              placeholder="https://www.instagram.com/reel/..."
            />
            <Button
              type="button"
              disabled={extracting || !inspirationUrl.trim()}
              onClick={() => void extractInspiration()}
            >
              {extracting ? "Extracting…" : "Extract script"}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            {extractorReady
              ? "Paste a reel URL, extract the spoken script, then rewrite it for your account. A typical reel costs about $0.006 to $0.02."
              : "Script extraction needs an Apify API token on the server. Add APIFY_TOKEN, then paste a reel URL here."}
          </p>
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)]">
        <Card>
          <CardContent className="gap-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium">Saved scripts</p>
              <Button
                type="button"
                size="sm"
                variant="outline"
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
            {scripts.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Extract an inspiration reel to start a script.
              </p>
            ) : (
              scripts.map((item) => (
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
                    <span className="mt-1 block truncate text-xs text-muted-foreground">
                      {item.permalink || "Written here"}
                    </span>
                  </span>
                  <Badge variant={item.script ? "success" : "muted"}>Saved</Badge>
                </button>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="gap-3">
            {selected ? (
              <>
                <Input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="Script title"
                />
                {sourceScript && (
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-muted-foreground">
                      Extracted inspiration
                    </p>
                    <p className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg border border-border px-3 py-2 text-sm leading-6 text-muted-foreground">
                      {sourceScript}
                    </p>
                  </div>
                )}
                <Textarea
                  value={script}
                  onChange={(event) => setScript(event.target.value)}
                  placeholder="Rewrite the script for your setup."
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
                {canManage && (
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
                  <Button type="button" disabled={saving} onClick={() => void saveScript()}>
                    {saving ? "Saving…" : "Save script"}
                  </Button>
                  {canManage && (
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
                    "Keep the extracted wording above, then rewrite the script for your product and voice."}
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                Paste an inspiration reel URL and extract the script.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
