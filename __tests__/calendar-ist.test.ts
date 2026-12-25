import { describe, expect, it } from "vitest";
import { formatIst, istLocalToUtc, utcToIstParts } from "../lib/calendar/ist";

describe("IST calendar helpers", () => {
  it("stores IST wall time as UTC", () => {
    const utc = istLocalToUtc("2026-12-26", "18:30");
    expect(utc.toISOString()).toBe("2026-12-26T13:00:00.000Z");
    expect(utcToIstParts(utc)).toEqual({ date: "2026-12-26", time: "18:30" });
  });

  it("formats a UTC instant in IST", () => {
    expect(formatIst("2026-12-26T13:00:00.000Z")).toContain("6:30");
  });
});
