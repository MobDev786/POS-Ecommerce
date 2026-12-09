import { isOpenNow, openingStatus, type OutletTiming } from '../src/features/checkout/openingHours';

// The week GetAllStoresWithProducts returns for a store open 10:00–23:55 daily.
const daily: OutletTiming[] = [1, 2, 3, 4, 5, 6, 7].map(day => ({
  day,
  intervalMinutes: 60,
  ranges: [{ open: '10:00', close: '23:55' }],
}));

// 2026-12-07 and 2026-07-06 are Mondays.
const utc = (month: number, date: number, hour: number, minute = 0) =>
  new Date(Date.UTC(2026, month, date, hour, minute));

describe("store clock (Malta's time, wherever the phone is)", () => {
  it('reads winter time as UTC+1', () => {
    expect(isOpenNow(daily, utc(11, 7, 9, 30), 'store')).toBe(true); // 10:30 in Malta
    expect(isOpenNow(daily, utc(11, 7, 8, 30), 'store')).toBe(false); // 09:30 in Malta
  });

  it('reads summer time as UTC+2', () => {
    expect(isOpenNow(daily, utc(6, 6, 8, 30), 'store')).toBe(true); // 10:30 in Malta
    expect(isOpenNow(daily, utc(6, 6, 7, 30), 'store')).toBe(false); // 09:30 in Malta
  });

  it('switches to summer time at 01:00 UTC on the last Sunday of March', () => {
    const night: OutletTiming[] = [{ day: 7, ranges: [{ open: '01:30', close: '02:30' }] }];
    // 2026-03-29 is the last Sunday of March.
    expect(isOpenNow(night, utc(2, 29, 0, 59), 'store')).toBe(true); // 01:59 CET
    expect(isOpenNow(night, utc(2, 29, 1, 0), 'store')).toBe(false); // 03:00 CEST
  });

  it('switches back at 01:00 UTC on the last Sunday of October', () => {
    const early: OutletTiming[] = [{ day: 7, ranges: [{ open: '02:00', close: '03:00' }] }];
    // 2026-10-25 is the last Sunday of October.
    expect(isOpenNow(early, utc(9, 25, 0, 30), 'store')).toBe(true); // 02:30 CEST
    expect(isOpenNow(early, utc(9, 25, 1, 30), 'store')).toBe(true); // 02:30 CET
    expect(isOpenNow(early, utc(9, 25, 2, 30), 'store')).toBe(false); // 03:30 CET
  });

  it("turns a Sunday-night UTC time into Monday in Malta", () => {
    const monday: OutletTiming[] = [{ day: 1, ranges: [{ open: '00:00', close: '01:00' }] }];
    expect(isOpenNow(monday, utc(11, 6, 23, 30), 'store')).toBe(true); // Mon 00:30 in Malta
  });
});

describe('device clock (the phone’s own time, for testing from elsewhere)', () => {
  it('reads the local wall time', () => {
    expect(isOpenNow(daily, new Date(2026, 11, 7, 10, 30), 'device')).toBe(true);
    expect(isOpenNow(daily, new Date(2026, 11, 7, 9, 30), 'device')).toBe(false);
  });
});

describe('openingStatus', () => {
  const local = (hour: number, minute = 0, date = 7) => new Date(2026, 11, date, hour, minute);

  it('gives the closing time while open', () => {
    expect(openingStatus(daily, local(12), 'device')).toEqual({ open: true, closesAt: '23:55' });
  });

  it('gives a same-day opening time before opening', () => {
    expect(openingStatus(daily, local(8), 'device')).toEqual({ open: false, opensAt: '10:00', opensToday: true });
  });

  it("gives the next day's opening time after closing", () => {
    expect(openingStatus(daily, local(23, 58), 'device')).toEqual({ open: false, opensAt: '10:00', opensToday: false });
  });

  it('skips days the store does not open', () => {
    const weekends: OutletTiming[] = [{ day: 6, ranges: [{ open: '11:00', close: '15:00' }] }];
    // Monday → next opening is Saturday.
    expect(openingStatus(weekends, local(12), 'device')).toEqual({ open: false, opensAt: '11:00', opensToday: false });
  });

  it('closes an overnight range at its end the next morning', () => {
    const late: OutletTiming[] = [{ day: 1, ranges: [{ open: '20:00', close: '02:00' }] }];
    expect(openingStatus(late, local(23), 'device')).toEqual({ open: true, closesAt: '02:00' });
  });

  it('runs back-to-back ranges together', () => {
    const split: OutletTiming[] = [{ day: 1, ranges: [{ open: '10:00', close: '14:00' }, { open: '14:00', close: '22:00' }] }];
    expect(openingStatus(split, local(12), 'device')).toEqual({ open: true, closesAt: '22:00' });
  });

  it('counts a store without timings as open, with no closing time', () => {
    expect(openingStatus(null, local(3), 'device')).toEqual({ open: true });
  });
});
