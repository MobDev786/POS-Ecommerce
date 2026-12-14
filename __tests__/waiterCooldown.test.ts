import {
  WAITER_COOLDOWN_MS,
  WAITER_RECALL_WINDOW_MS,
  waiterCallLapsed,
  waiterDrain,
  waiterSecondsLeft,
} from '../src/features/dineIn/waiterCooldown';

describe('waiterSecondsLeft', () => {
  const sentAt = 1_800_000_000_000;
  const until = sentAt + WAITER_COOLDOWN_MS;

  it('counts down 30 seconds after a call', () => {
    expect(waiterSecondsLeft(until, sentAt)).toBe(30);
  });

  it('rounds a part second up, so it never shows 0 while still waiting', () => {
    expect(waiterSecondsLeft(until, until - 200)).toBe(1);
  });

  it('is zero once the cooldown is over, and with no call made', () => {
    expect(waiterSecondsLeft(until, until)).toBe(0);
    expect(waiterSecondsLeft(0, sentAt)).toBe(0);
  });
});

describe('waiterCallLapsed', () => {
  const sentAt = 1_800_000_000_000;
  const until = sentAt + WAITER_COOLDOWN_MS;

  it('is false with no call made, and while the timer runs', () => {
    expect(waiterCallLapsed(0, sentAt)).toBe(false);
    expect(waiterCallLapsed(until, until - 1)).toBe(false);
  });

  it('is true once the timer is over, so the diner is asked to call again', () => {
    expect(waiterCallLapsed(until, until)).toBe(true);
    expect(waiterCallLapsed(until, until + 5 * 60 * 1000)).toBe(true);
  });

  it('forgets a call from an earlier visit', () => {
    expect(waiterCallLapsed(until, until + WAITER_RECALL_WINDOW_MS)).toBe(false);
  });
});

describe('waiterDrain', () => {
  const sentAt = 1_800_000_000_000;
  const until = sentAt + WAITER_COOLDOWN_MS;

  it('starts full with the whole 30 seconds to drain', () => {
    expect(waiterDrain(until, sentAt)).toEqual({ from: 1, msLeft: 30_000 });
  });

  it('picks up part way, to the millisecond', () => {
    expect(waiterDrain(until, sentAt + 12_500)).toEqual({ from: 17_500 / 30_000, msLeft: 17_500 });
  });

  it('is empty once the time is up', () => {
    expect(waiterDrain(until, until + 1_000)).toEqual({ from: 0, msLeft: 0 });
  });

  it('never starts more than full when the clock moved back', () => {
    expect(waiterDrain(until, sentAt - 5_000)).toEqual({ from: 1, msLeft: 30_000 });
  });
});
