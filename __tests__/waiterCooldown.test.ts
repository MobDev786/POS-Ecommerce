import { WAITER_COOLDOWN_MS, waiterSecondsLeft } from '../src/features/dineIn/waiterCooldown';

describe('waiterSecondsLeft', () => {
  const sentAt = 1_800_000_000_000;
  const until = sentAt + WAITER_COOLDOWN_MS;

  it('counts down a full minute after a call', () => {
    expect(waiterSecondsLeft(until, sentAt)).toBe(60);
  });

  it('rounds a part second up, so it never shows 0 while still waiting', () => {
    expect(waiterSecondsLeft(until, until - 200)).toBe(1);
  });

  it('is zero once the cooldown is over, and with no call made', () => {
    expect(waiterSecondsLeft(until, until)).toBe(0);
    expect(waiterSecondsLeft(0, sentAt)).toBe(0);
  });
});
