import { NextRequest, NextResponse } from "next/server";
import { publishDueScheduledPosts } from "@/lib/calendar/schedule";

export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET || process.env.NEXTAUTH_SECRET;

  if (authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  const results = await publishDueScheduledPosts();
  return NextResponse.json({ success: true, data: results });
}
