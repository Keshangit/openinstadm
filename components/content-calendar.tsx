"use client";

import { useEffect, useMemo, useState } from "react";
import { gooeyToast } from "goey-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface CalendarPost {
  id: string;
  mediaType: string;
  coverUrl: string | null;
  caption: string | null;
  trialReel: boolean;
  scheduledDate: string;
  scheduledTime: string;
  scheduledLabel: string;
  status: string;
  permalink: string | null;
  error: string | null;
  username: string;
}

function todayIst(): { year: number; month: number; date: string; time: string } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const read = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return {
    year: Number(read("year")),
    month: Number(read("month")) - 1,
    date: `${read("year")}-${read("month")}-${read("day")}`,
    time: `${read("hour")}:${read("minute")}`,
  };
}

export default function ContentCalendar({
  accounts,
  canManage,
}: {
  accounts: Array<{ id: string; username: string }>;
  canManage: boolean;
}) {
  const now = todayIst();
  const [posts, setPosts] = useState<CalendarPost[]>([]);
  const [year, setYear] = useState(now.year);
  const [month, setMonth] = useState(now.month);
  const [selectedDate, setSelectedDate] = useState(now.date);
  const [time, setTime] = useState("18:30");
  const [caption, setCaption] = useState("");
  const [mediaUrl, setMediaUrl] = useState("");
  const [hostedMediaId, setHostedMediaId] = useState<string | null>(null);
  const [coverUrl, setCoverUrl] = useState("");
  const [hostedCoverId, setHostedCoverId] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<"REELS" | "IMAGE">("REELS");
  const [trialReel, setTrialReel] = useState(false);
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [saving, setSaving] = useState(false);

  async function load() {
    const response = await fetch("/api/calendar");
    const payload = await response.json();
    if (!response.ok || !payload.success) {
      throw new Error(payload.error ?? "Could not load calendar");
    }
    setPosts(payload.data as CalendarPost[]);
  }

  useEffect(() => {
    void load().catch((error: unknown) => {
      gooeyToast.error(error instanceof Error ? error.message : "Could not load calendar");
    });
  }, []);

  const days = useMemo(() => {
    const count = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    return Array.from({ length: count }, (_, index) => {
      const day = String(index + 1).padStart(2, "0");
      const monthLabel = String(month + 1).padStart(2, "0");
      return `${year}-${monthLabel}-${day}`;
    });
  }, [year, month]);

  const leadingBlanks = useMemo(() => {
    const first = `${year}-${String(month + 1).padStart(2, "0")}-01`;
    const weekday = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      weekday: "short",
    }).format(new Date(`${first}T00:00:00+05:30`));
    return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(weekday);
  }, [year, month]);

  const postsByDate = useMemo(() => {
    const map = new Map<string, CalendarPost[]>();
    for (const post of posts) {
      const list = map.get(post.scheduledDate) ?? [];
      list.push(post);
      map.set(post.scheduledDate, list);
    }
    return map;
  }, [posts]);

  const selectedPosts = postsByDate.get(selectedDate) ?? [];
  const monthLabel = new Date(Date.UTC(year, month, 1)).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  async function uploadFile(file: File, kind: "media" | "cover" = "media") {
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
      setCoverUrl("");
      gooeyToast.success("Cover photo uploaded");
      return;
    }
    setHostedMediaId(payload.data.id as string);
    setMediaUrl("");
    gooeyToast.success("Media uploaded");
  }

  async function schedulePost() {
    setSaving(true);
    try {
      const response = await fetch("/api/calendar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instagramAccountId: accountId,
          mediaType,
          mediaUrl: mediaUrl || undefined,
          hostedMediaId: hostedMediaId || undefined,
          coverUrl: mediaType === "REELS" ? coverUrl || undefined : undefined,
          hostedCoverId:
            mediaType === "REELS" ? hostedCoverId || undefined : undefined,
          caption,
          trialReel,
          date: selectedDate,
          time,
        }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.success) {
        throw new Error(payload.error ?? "Could not schedule");
      }
      setCaption("");
      setMediaUrl("");
      setHostedMediaId(null);
      setCoverUrl("");
      setHostedCoverId(null);
      await load();
      gooeyToast.success("Scheduled in IST");
    } catch (error) {
      gooeyToast.error(error instanceof Error ? error.message : "Could not schedule");
    } finally {
      setSaving(false);
    }
  }

  async function cancelPost(id: string) {
    const response = await fetch(`/api/calendar?id=${id}`, { method: "DELETE" });
    const payload = await response.json();
    if (!response.ok || !payload.success) {
      gooeyToast.error(payload.error ?? "Could not cancel");
      return;
    }
    await load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Content calendar</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Schedule reels and images for future dates. All times are IST.
        </p>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Card>
          <CardContent className="gap-4">
            <div className="flex items-center justify-between">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  const next = month === 0 ? 11 : month - 1;
                  setMonth(next);
                  if (month === 0) setYear((value) => value - 1);
                }}
              >
                Previous
              </Button>
              <p className="text-sm font-medium">{monthLabel}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  const next = month === 11 ? 0 : month + 1;
                  setMonth(next);
                  if (month === 11) setYear((value) => value + 1);
                }}
              >
                Next
              </Button>
            </div>
            <div className="grid grid-cols-7 gap-1">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((label) => (
                <p key={label} className="px-1 text-[10px] font-medium text-muted-foreground">
                  {label}
                </p>
              ))}
              {Array.from({ length: leadingBlanks }, (_, index) => (
                <div key={`blank-${index}`} />
              ))}
              {days.map((day) => {
                const count = postsByDate.get(day)?.length ?? 0;
                const selected = day === selectedDate;
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => setSelectedDate(day)}
                    className={`min-h-16 rounded-lg border px-1 py-2 text-left text-xs ${
                      selected
                        ? "border-primary bg-primary/10"
                        : "border-border hover:bg-muted/50"
                    }`}
                  >
                    <span className="font-medium">{Number(day.slice(-2))}</span>
                    {count > 0 && (
                      <span className="mt-1 block text-[10px] text-muted-foreground">
                        {count} post{count === 1 ? "" : "s"}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <div className="space-y-4">
          {canManage && (
            <Card>
              <CardContent className="gap-3">
                <p className="text-sm font-medium">Schedule for {selectedDate} IST</p>
                {accounts.length > 1 && (
                  <Select value={accountId} onValueChange={(value) => value && setAccountId(value)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {accounts.map((account) => (
                        <SelectItem key={account.id} value={account.id}>
                          @{account.username}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                <Input
                  type="time"
                  value={time}
                  onChange={(event) => setTime(event.target.value)}
                />
                <Select
                  value={mediaType}
                  onValueChange={(value) => value && setMediaType(value as "REELS" | "IMAGE")}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="REELS">Reel</SelectItem>
                    <SelectItem value="IMAGE">Image</SelectItem>
                  </SelectContent>
                </Select>
                <Input
                  value={mediaUrl}
                  onChange={(event) => {
                    setMediaUrl(event.target.value);
                    setHostedMediaId(null);
                  }}
                  placeholder="Public HTTPS media URL"
                />
                <Input
                  type="file"
                  accept="image/jpeg,video/mp4,video/quicktime"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) {
                      void uploadFile(file).catch((error: unknown) => {
                        gooeyToast.error(
                          error instanceof Error ? error.message : "Upload failed"
                        );
                      });
                    }
                  }}
                />
                {hostedMediaId && (
                  <p className="text-xs text-muted-foreground">Uploaded file ready</p>
                )}
                {mediaType === "REELS" && (
                  <>
                    <Input
                      value={coverUrl}
                      onChange={(event) => {
                        setCoverUrl(event.target.value);
                        setHostedCoverId(null);
                      }}
                      placeholder="Public HTTPS cover photo URL"
                    />
                    <Input
                      type="file"
                      accept="image/jpeg"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) {
                          void uploadFile(file, "cover").catch((error: unknown) => {
                            gooeyToast.error(
                              error instanceof Error ? error.message : "Cover upload failed"
                            );
                          });
                        }
                      }}
                    />
                    <p className="text-xs text-muted-foreground">
                      Optional reel cover. Use a JPEG, 8 MB max, 9:16 recommended.
                    </p>
                    {hostedCoverId && (
                      <p className="text-xs text-muted-foreground">Cover photo ready</p>
                    )}
                  </>
                )}
                <Textarea
                  value={caption}
                  onChange={(event) => setCaption(event.target.value)}
                  placeholder="Caption"
                />
                <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
                  <span className="text-sm">Publish as trial reel</span>
                  <Switch
                    checked={trialReel}
                    onCheckedChange={setTrialReel}
                    disabled={mediaType !== "REELS"}
                  />
                </div>
                <Button type="button" onClick={() => void schedulePost()} disabled={saving}>
                  {saving ? "Scheduling..." : "Schedule post"}
                </Button>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent className="gap-3">
              <p className="text-sm font-medium">{selectedDate} IST</p>
              {selectedPosts.length === 0 ? (
                <p className="text-sm text-muted-foreground">No posts scheduled</p>
              ) : (
                selectedPosts.map((post) => (
                  <div key={post.id} className="rounded-lg border border-border px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium">{post.scheduledLabel}</p>
                      <Badge variant="outline">{post.status}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      @{post.username} · {post.trialReel ? "Trial reel" : post.mediaType}
                      {post.coverUrl ? " · Cover photo" : ""}
                    </p>
                    {post.caption && (
                      <p className="mt-1 line-clamp-2 text-sm">{post.caption}</p>
                    )}
                    {post.error && (
                      <p className="mt-1 text-xs text-destructive">{post.error}</p>
                    )}
                    {post.permalink && (
                      <a
                        href={post.permalink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-flex text-xs text-primary hover:underline"
                      >
                        Open on Instagram
                      </a>
                    )}
                    {canManage && (post.status === "SCHEDULED" || post.status === "FAILED") && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="mt-2"
                        onClick={() => void cancelPost(post.id)}
                      >
                        Cancel
                      </Button>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
