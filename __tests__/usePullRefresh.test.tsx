import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { usePullRefresh } from '../src/features/network/usePullRefresh';

let seen: ReturnType<typeof usePullRefresh>;
function Probe({ refetch }: { refetch: () => unknown }) {
  seen = usePullRefresh(refetch);
  return null;
}

describe('usePullRefresh', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('refreshes until the server has answered, then shows the page again', async () => {
    let answer: () => void = () => {};
    const refetch = jest.fn(() => new Promise<void>(resolve => (answer = resolve)));
    await act(async () => {
      TestRenderer.create(<Probe refetch={refetch} />);
    });
    expect(seen.refreshing).toBe(false);

    await act(async () => seen.onRefresh());
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(seen.refreshing).toBe(true);

    await act(async () => {
      await jest.advanceTimersByTimeAsync(2000);
    });
    expect(seen.refreshing).toBe(true);

    await act(async () => {
      answer();
      await jest.runAllTimersAsync();
    });
    expect(seen.refreshing).toBe(false);
  });
});
