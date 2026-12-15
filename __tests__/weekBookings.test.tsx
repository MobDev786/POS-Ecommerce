import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

import { fetchBookings } from '../src/features/reservations/reservationApi';
import { useWeekBookings, type ReservationSetup, type WeekBookings } from '../src/features/reservations/useReservationBooking';

jest.mock('../src/features/reservations/reservationApi', () => ({
  fetchBookings: jest.fn(),
  fetchReservationStore: jest.fn(),
  fetchSchedules: jest.fn(),
}));
jest.mock('../src/store/hooks', () => ({ useAppSelector: () => null }));

const fetchMock = fetchBookings as jest.Mock;

const setup = {
  siteHash: 'abc',
  storeOutletId: '1&&_x',
  scheduleId: 3,
  schedule: { scheduleType: 'weekly' },
} as unknown as ReservationSetup;

const ok = (bookings: unknown[]) => ({ success: true, data: bookings });

/** Resolves when the test says so. */
function deferred() {
  let resolve: (value: unknown) => void = () => undefined;
  const promise = new Promise(r => (resolve = r));
  return { promise, resolve };
}

let seen: WeekBookings[] = [];
function Probe({ retry, refresh }: { retry: number; refresh: number }) {
  seen.push(useWeekBookings(setup, '2026-12-16', retry, refresh));
  return null;
}

let renderer: TestRenderer.ReactTestRenderer;
async function render(retry: number, refresh: number) {
  await act(async () => {
    if (renderer) {
      renderer.update(<Probe retry={retry} refresh={refresh} />);
    } else {
      renderer = TestRenderer.create(<Probe retry={retry} refresh={refresh} />);
    }
  });
}

beforeEach(() => {
  seen = [];
  fetchMock.mockReset();
  renderer = undefined as unknown as TestRenderer.ReactTestRenderer;
});
afterEach(() => act(() => renderer?.unmount()));

describe('useWeekBookings', () => {
  it('asks again quietly when told bookings changed: no loading state in between', async () => {
    fetchMock.mockResolvedValueOnce(ok([{ id: 1 }]));
    await render(0, 0);
    expect(seen[seen.length - 1].bookings).toEqual([{ id: 1 }]);

    const later = deferred();
    fetchMock.mockReturnValueOnce(later.promise);
    const before = seen.length;
    await render(0, 1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(seen.slice(before).every(state => !state.loading && state.bookings?.length === 1)).toBe(true);

    await act(async () => later.resolve(ok([{ id: 1 }, { id: 2 }])));
    expect(seen[seen.length - 1]).toMatchObject({ loading: false, bookings: [{ id: 1 }, { id: 2 }] });
  });

  it('keeps what it showed when a quiet reload fails', async () => {
    fetchMock.mockResolvedValueOnce(ok([{ id: 1 }]));
    await render(0, 0);
    fetchMock.mockRejectedValueOnce(new Error('offline'));
    await render(0, 1);
    expect(seen[seen.length - 1]).toMatchObject({ loading: false, error: null, bookings: [{ id: 1 }] });
  });

  it('still shows loading on a retry', async () => {
    fetchMock.mockResolvedValueOnce(ok([]));
    await render(0, 0);
    fetchMock.mockReturnValueOnce(deferred().promise);
    await render(1, 0);
    expect(seen[seen.length - 1].loading).toBe(true);
  });

  it('a quiet reload during a first load does not leave it loading for good', async () => {
    const first = deferred();
    fetchMock.mockReturnValueOnce(first.promise);
    await render(0, 0);
    expect(seen[seen.length - 1].loading).toBe(true);

    fetchMock.mockResolvedValueOnce(ok([{ id: 5 }]));
    await render(0, 1);
    expect(seen[seen.length - 1]).toMatchObject({ loading: false, bookings: [{ id: 5 }] });
  });
});
