"use client";

import { useState } from "react";
import { gooeyToast } from "goey-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

export default function SettingsMcp({
  mcpUrl,
  apiKey,
}: {
  mcpUrl: string;
  apiKey: string | null;
}) {
  const [revealed, setRevealed] = useState(false);

  async function copy(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      gooeyToast.success(`${label} copied`);
    } catch {
      gooeyToast.error(`Could not copy ${label.toLowerCase()}`);
    }
  }

  return (
    <Card>
      <CardContent className="gap-4">
        <div>
          <h2 className="text-base font-semibold text-foreground">
            Claude MCP
          </h2>
          <p className="text-sm text-muted-foreground">
            Connect Claude to this workspace to read analytics, upload and
            publish reels, schedule them in IST with a cover photo, extract
            inspiration scripts, create comment-to-DM campaigns, and turn on DM
            keyword triggers.
          </p>
        </div>
        <Separator />
        <div className="space-y-3">
          <Field
            label="Server URL"
            value={mcpUrl}
            onCopy={() => void copy("Server URL", mcpUrl)}
          />
          <Field
            label="Authorization header"
            value={
              apiKey
                ? revealed
                  ? `Bearer ${apiKey}`
                  : "Bearer ••••••••••••••••"
                : "MCP_API_KEY is not set"
            }
            onCopy={
              apiKey
                ? () => void copy("Authorization header", `Bearer ${apiKey}`)
                : undefined
            }
          />
          {apiKey && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setRevealed((value) => !value)}
            >
              {revealed ? "Hide key" : "Show key"}
            </Button>
          )}
          <ol className="list-decimal space-y-1 pl-4 text-xs text-muted-foreground">
            <li>In Claude, open Connectors and add a custom connector.</li>
            <li>Paste the server URL.</li>
            <li>
              Choose API key or request headers, then send Authorization as
              Bearer plus the key.
            </li>
            <li>Turn the connector on in a chat and ask about a reel.</li>
            <li>
              To publish, ask Claude to upload the reel with
              upload_publish_media, then publish or schedule it. A public video
              URL also works.
            </li>
          </ol>
        </div>
      </CardContent>
    </Card>
  );
}

function Field({
  label,
  value,
  onCopy,
}: {
  label: string;
  value: string;
  onCopy?: () => void;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="break-all text-sm font-medium text-foreground">{value}</p>
      </div>
      {onCopy && (
        <Button type="button" variant="outline" size="sm" onClick={onCopy}>
          Copy
        </Button>
      )}
    </div>
  );
}
