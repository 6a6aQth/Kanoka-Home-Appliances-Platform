export const WARRANTY_ELIGIBLE_STATUS = "ready_for_collection" as const;

/** Cover stays open after the customer or admin marks the order collected. */
export function isCoverOpenStatus(status: string): boolean {
  return status === "ready_for_collection" || status === "collected";
}

export const WARRANTY_NOT_READY_MESSAGE =
  "Register a serial once the order is ready for collection.";

export const WARRANTY_COLLECTION_DATE_MISSING =
  "This order has no collection date on record.";

/** Store calendar. Malawi (Africa/Blantyre) is UTC+2 with no daylight saving. */
export const WARRANTY_CALENDAR_TZ = "Africa/Blantyre";

export const WARRANTY_COVER_MONTHS = 3;

export function calendarDateInZone(instant: Date, timeZone = WARRANTY_CALENDAR_TZ): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(instant);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;
  if (!year || !month || !day) {
    throw new Error("Could not read a calendar date");
  }
  return `${year}-${month}-${day}`;
}

export function earliestCollectionDate(events: { status: string; occurredAt: string }[]): string | null {
  let earliestMs: number | null = null;
  let earliestAt: string | null = null;
  for (const event of events) {
    if (event.status !== WARRANTY_ELIGIBLE_STATUS) continue;
    const ms = new Date(event.occurredAt).getTime();
    if (Number.isNaN(ms)) continue;
    if (earliestMs === null || ms < earliestMs) {
      earliestMs = ms;
      earliestAt = event.occurredAt;
    }
  }
  return earliestAt ? calendarDateInZone(new Date(earliestAt)) : null;
}

function parseIsoDate(iso: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) throw new Error("Invalid calendar date");
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

/** Same day-of-month, or the last day of the target month when that day does not exist. */
export function addCalendarMonths(isoDate: string, months: number): string {
  const { year, month, day } = parseIsoDate(isoDate);
  const monthIndex = month - 1 + months;
  const targetYear = year + Math.floor(monthIndex / 12);
  const targetMonth = ((monthIndex % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clamped = Math.min(day, lastDay);
  return `${String(targetYear).padStart(4, "0")}-${String(targetMonth + 1).padStart(2, "0")}-${String(clamped).padStart(2, "0")}`;
}

export function calendarDaysUntil(fromIso: string, toIso: string): number {
  const from = parseIsoDate(fromIso);
  const to = parseIsoDate(toIso);
  const start = Date.UTC(from.year, from.month - 1, from.day);
  const end = Date.UTC(to.year, to.month - 1, to.day);
  return Math.round((end - start) / 86_400_000);
}

export function formatCalendarDate(iso: string): string {
  const { year, month, day } = parseIsoDate(iso);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export type WarrantyCover = {
  coverEnd: string;
  daysRemaining: number;
  expired: boolean;
};

export function warrantyCover(collectionDate: string, todayIso: string): WarrantyCover {
  const coverEnd = addCalendarMonths(collectionDate, WARRANTY_COVER_MONTHS);
  const days = calendarDaysUntil(todayIso, coverEnd);
  if (days < 0) return { coverEnd, daysRemaining: 0, expired: true };
  return { coverEnd, daysRemaining: days, expired: false };
}

export function warrantyCountdownLabel(cover: Pick<WarrantyCover, "daysRemaining" | "expired">): string {
  if (cover.expired) return "Expired";
  if (cover.daysRemaining === 0) return "Expires today";
  if (cover.daysRemaining === 1) return "1 day remaining";
  return `${cover.daysRemaining} days remaining`;
}
