/**
 * Opening hours as the web storefront reads them (`outletTimings`).
 *
 * `day` is 1 = Monday … 7 = Sunday. A range whose close is not after its open
 * runs past midnight. Times are compared in the phone's local time, and a
 * store that gives no timings counts as open.
 */

export type OutletTiming = {
  day: number;
  intervalMinutes?: number;
  ranges?: { open?: string; close?: string }[];
};

export type OutletTimingsEntry = {
  storeOutletID?: number | string;
  timings?: OutletTiming[];
};

const DAY = 24 * 60;
const WEEK = 7 * DAY;

const minutes = (value: string | undefined): number | null => {
  const [hours, mins] = String(value ?? '').split(':').map(Number);
  if (!value || !Number.isFinite(hours)) {
    return null;
  }
  return hours * 60 + (Number.isFinite(mins) ? mins : 0);
};

const bareId = (value: number | string | undefined) => Number(String(value ?? '').split('&&_')[0]);

/** The outlet's own timings; a store with a single entry uses that one. */
export function timingsForOutlet(
  entries: readonly OutletTimingsEntry[] | null | undefined,
  outletId: number,
): OutletTiming[] | null {
  const list = Array.isArray(entries) ? entries : [];
  const own = list.find(entry => bareId(entry?.storeOutletID) === outletId)?.timings;
  return own ?? (list.length === 1 ? list[0]?.timings ?? null : null);
}

/** Week-minute intervals [start, end), end possibly past the week's end. */
function intervals(timings: readonly OutletTiming[]): [number, number][] {
  const result: [number, number][] = [];
  for (const timing of timings) {
    const day = Number(timing?.day);
    if (day < 1 || day > 7) {
      continue;
    }
    for (const range of timing.ranges ?? []) {
      const open = minutes(range?.open);
      const close = minutes(range?.close);
      if (open == null || close == null) {
        continue;
      }
      const start = (day - 1) * DAY + open;
      result.push([start, start + (close > open ? close - open : DAY - open + close)]);
    }
  }
  return result;
}

export function isOpenNow(timings: readonly OutletTiming[] | null | undefined, now: Date): boolean {
  const ranges = intervals(timings ?? []);
  if (ranges.length === 0) {
    return true;
  }
  const minute = ((now.getDay() + 6) % 7) * DAY + now.getHours() * 60 + now.getMinutes();
  return ranges.some(
    ([start, end]) => (minute >= start && minute < end) || (minute + WEEK >= start && minute + WEEK < end),
  );
}
