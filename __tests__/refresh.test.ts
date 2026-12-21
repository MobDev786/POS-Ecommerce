import { bannerBottom, floatingAbove, isTabRoute, refreshAll, selectApiBusy } from '../src/features/network/refresh';

describe('isTabRoute: screens that show the floating tab bar', () => {
  it('is each of the four tabs', () => {
    expect(['HomeTab', 'MarketsTab', 'OrdersTab', 'AccountTab'].map(isTabRoute)).toEqual([true, true, true, true]);
  });

  it('is no stack screen, and no screen at all before navigation is ready', () => {
    expect(['Merchant', 'Chains', 'Product', 'Main'].map(isTabRoute)).toEqual([false, false, false, false]);
    expect(isTabRoute(undefined)).toBe(false);
  });
});

describe('bannerBottom: where the offline banner sits', () => {
  const metrics = { bottom: 30, clearance: 96 };

  it('sits above the tab bar on a tab', () => {
    expect(bannerBottom(true, metrics)).toBeGreaterThan(metrics.clearance);
  });

  it('drops to just above the navigation bar where there is no tab bar', () => {
    const low = bannerBottom(false, metrics);
    expect(low).toBeGreaterThan(metrics.bottom - 1);
    expect(low).toBeLessThan(metrics.clearance);
  });
});

describe('selectApiBusy: whether a load is under way', () => {
  const state = (statuses: string[]) =>
    ({
      api: { queries: Object.fromEntries(statuses.map((status, i) => [`q${i}`, { status }])) },
    }) as never;

  it('is true while any query is pending', () => {
    expect(selectApiBusy(state(['fulfilled', 'pending']))).toBe(true);
  });

  it('is false when every query has settled, or there are none', () => {
    expect(selectApiBusy(state(['fulfilled', 'rejected', 'uninitialized']))).toBe(false);
    expect(selectApiBusy(state([]))).toBe(false);
  });
});

describe('refreshAll: a pull to refresh', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('calls every refetch', async () => {
    const a = jest.fn(() => Promise.resolve());
    const b = jest.fn(() => Promise.resolve());
    const done = refreshAll([a, b], 0);
    await jest.runAllTimersAsync();
    await done;
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
  });

  it('waits for the slowest call', async () => {
    let finish: () => void = () => {};
    const slow = () => new Promise<void>(resolve => (finish = resolve));
    let settled = false;
    refreshAll([slow], 0).then(() => (settled = true));
    await jest.advanceTimersByTimeAsync(5000);
    expect(settled).toBe(false);
    finish();
    await jest.runAllTimersAsync();
    expect(settled).toBe(true);
  });

  it('lasts at least the minimum, so the skeleton does not flash', async () => {
    let settled = false;
    refreshAll([() => Promise.resolve()], 600).then(() => (settled = true));
    await jest.advanceTimersByTimeAsync(500);
    expect(settled).toBe(false);
    await jest.advanceTimersByTimeAsync(200);
    expect(settled).toBe(true);
  });

  it('still finishes when a call fails or returns nothing', async () => {
    let settled = false;
    refreshAll([() => Promise.reject(new Error('down')), () => undefined], 0).then(() => (settled = true));
    await jest.runAllTimersAsync();
    expect(settled).toBe(true);
  });
});

describe('floatingAbove: bars the offline banner must clear', () => {
  const none = { basketBar: false, ordersPill: false, orderCard: false };

  it('is nothing when no bar floats on the screen', () => {
    expect(floatingAbove('Merchant', none)).toBe(0);
    expect(floatingAbove('HomeTab', none)).toBe(0);
    expect(floatingAbove('Chains', { basketBar: true, ordersPill: true, orderCard: true })).toBe(0);
  });

  it("clears a store's basket bar, and the orders pill over it", () => {
    const bar = floatingAbove('Merchant', { ...none, basketBar: true });
    expect(bar).toBeGreaterThan(0);
    expect(floatingAbove('Merchant', { ...none, basketBar: true, ordersPill: true })).toBeGreaterThan(bar);
    expect(floatingAbove('Merchant', { ...none, ordersPill: true })).toBeGreaterThan(0);
  });

  it("clears Home's order-in-progress card", () => {
    expect(floatingAbove('HomeTab', { ...none, orderCard: true }, 84)).toBeGreaterThan(84);
  });
});
