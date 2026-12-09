import { env } from '../../config/env';

/**
 * Opening hours as the web storefront reads them (`outletTimings`, from
 * GetAllStoresWithProducts).
 *
 * `day` is 1 = Monday … 7 = Sunday. A range whose close is not after its open
 * runs past midnight, and a store that gives no timings counts as open.
 *
 * The hours are the store's own wall-clock times, so by default they are read
 * on Malta's clock wherever the phone is ('store'). 'device' reads them on the
 * phone's own clock instead, for testing from another time zone; which one
 * the app uses is `env.openingHours.clock`.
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

export type HoursClock = 'store' | 'device';

export type OpeningStatus =
  | { open: true; closesAt?: string }
  | { open: false; opensAt: string; opensToday: boolean };

const DAY = 24 * 60;
const WEEK = 7 * DAY;
const HOUR_MS = 60 * 60 * 1000;

const minutes = (value: string | undefined): number | null => {
  const [hours, mins] = String(value ?? '').split(':').map(Number);
  if (!value || !Number.isFinite(hours)) {
    return null;
  }
  return hours * 60 + (Number.isFinite(mins) ? mins : 0);
};

const clockText = (minute: number) => {
  const inDay = ((minute % DAY) + DAY) % DAY;
  return `${String(Math.floor(inDay / 60)).padStart(2, '0')}:${String(inDay % 60).padStart(2, '0')}`;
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

/** 01:00 UTC on the last Sunday of the month: when EU clocks change. */
const lastSundayChange = (year: number, month: number) => {
  const lastDay = new Date(Date.UTC(year, month + 1, 0));
  return Date.UTC(year, month, lastDay.getUTCDate() - lastDay.getUTCDay(), 1);
};

/** Malta: UTC+1, and UTC+2 from the last Sunday of March to that of October. */
const maltaOffsetHours = (now: Date) => {
  const year = now.getUTCFullYear();
  const time = now.getTime();
  return time >= lastSundayChange(year, 2) && time < lastSundayChange(year, 9) ? 2 : 1;
};

/** Minutes since Monday 00:00 on the chosen clock. */
function weekMinute(now: Date, clock: HoursClock): number {
  if (clock === 'device') {
    return ((now.getDay() + 6) % 7) * DAY + now.getHours() * 60 + now.getMinutes();
  }
  const malta = new Date(now.getTime() + maltaOffsetHours(now) * HOUR_MS);
  return ((malta.getUTCDay() + 6) % 7) * DAY + malta.getUTCHours() * 60 + malta.getUTCMinutes();
}

/** Week-minute intervals [start, end), sorted, with touching ones joined. */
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
  result.sort((a, b) => a[0] - b[0]);
  const joined: [number, number][] = [];
  for (const [start, end] of result) {
    const last = joined[joined.length - 1];
    if (last && start <= last[1]) {
      last[1] = Math.max(last[1], end);
    } else {
      joined.push([start, end]);
    }
  }
  return joined;
}

export function openingStatus(
  timings: readonly OutletTiming[] | null | undefined,
  now: Date,
  clock: HoursClock = env.openingHours.clock,
): OpeningStatus {
  const ranges = intervals(timings ?? []);
  if (ranges.length === 0) {
    return { open: true };
  }
  const minute = weekMinute(now, clock);

  for (const [start, end] of ranges) {
    for (const at of [minute, minute + WEEK]) {
      if (at >= start && at < end) {
        // A range ending where the week's first one starts runs on into it.
        const first = ranges[0];
        const closes = end >= WEEK && first[0] <= end - WEEK ? Math.max(end, first[1] + WEEK) : end;
        return { open: true, closesAt: clockText(closes) };
      }
    }
  }

  const next = ranges.find(([start]) => start > minute) ?? ranges[0];
  const wait = (next[0] - minute + WEEK) % WEEK;
  return {
    open: false,
    opensAt: clockText(next[0]),
    opensToday: wait < DAY - (minute % DAY),
  };
}

export const isOpenNow = (
  timings: readonly OutletTiming[] | null | undefined,
  now: Date,
  clock: HoursClock = env.openingHours.clock,
): boolean => openingStatus(timings, now, clock).open;
