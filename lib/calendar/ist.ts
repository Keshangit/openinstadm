export const CALENDAR_TIMEZONE = "Asia/Kolkata";

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function istLocalToUtc(date: string, time: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) {
    throw new Error("Use an IST date as YYYY-MM-DD and time as HH:MM");
  }
  const utc = new Date(`${date}T${time}:00+05:30`);
  if (Number.isNaN(utc.getTime())) {
    throw new Error("Invalid IST date or time");
  }
  return utc;
}

export function utcToIstParts(value: Date): { date: string; time: string } {
  const ist = new Date(value.getTime() + IST_OFFSET_MS);
  const iso = ist.toISOString();
  return {
    date: iso.slice(0, 10),
    time: iso.slice(11, 16),
  };
}

export function formatIst(value: Date | string): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: CALENDAR_TIMEZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

export function istMonthDays(year: number, monthIndex: number): string[] {
  const days = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  return Array.from({ length: days }, (_, index) => {
    const day = String(index + 1).padStart(2, "0");
    const month = String(monthIndex + 1).padStart(2, "0");
    return `${year}-${month}-${day}`;
  });
}
