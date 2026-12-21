import { withOfflineFallback } from '../src/services/api/offlineFallback';
import { serverReached, serverUnreachable } from '../src/features/network/networkSlice';

function fakeCache(saved: Record<string, unknown> = {}) {
  const writes: [string, unknown][] = [];
  return {
    writes,
    save: async (args: { url: string }, data: unknown) => {
      writes.push([args.url, data]);
    },
    read: async (args: { url: string }) => saved[args.url],
  };
}

describe('withOfflineFallback', () => {
  it('saves a page that loaded, and says the server answered', async () => {
    const cache = fakeCache();
    const dispatch = jest.fn();
    const result = await withOfflineFallback({ url: 'home/feed' }, async () => ({ data: 'fresh' }), { cache, dispatch });
    expect(result).toEqual({ data: 'fresh' });
    expect(cache.writes).toEqual([['home/feed', 'fresh']]);
    expect(dispatch).toHaveBeenCalledWith(serverReached());
  });

  it('shows the saved page when the server cannot be reached', async () => {
    const dispatch = jest.fn();
    const result = await withOfflineFallback(
      { url: 'home/feed' },
      async () => ({ error: { status: 0, message: 'offline' } }),
      { cache: fakeCache({ 'home/feed': 'saved' }), dispatch },
    );
    expect(result).toEqual({ data: 'saved' });
    expect(dispatch).toHaveBeenCalledWith(serverUnreachable());
  });

  it('still fails when nothing was saved for that page', async () => {
    const result = await withOfflineFallback(
      { url: 'chains/9' },
      async () => ({ error: { status: 503, message: 'down' } }),
      { cache: fakeCache(), dispatch: jest.fn() },
    );
    expect(result).toEqual({ error: { status: 503, message: 'down' } });
  });

  it('never answers a real error (404) or an uncached call (orders) from the saved copy', async () => {
    const cache = fakeCache({ 'merchants/1': 'saved', 'orders/history': 'saved' });
    await expect(
      withOfflineFallback({ url: 'merchants/1' }, async () => ({ error: { status: 404, message: 'gone' } }), { cache, dispatch: jest.fn() }),
    ).resolves.toEqual({ error: { status: 404, message: 'gone' } });
    await expect(
      withOfflineFallback({ url: 'orders/history' }, async () => ({ error: { status: 0, message: 'offline' } }), { cache, dispatch: jest.fn() }),
    ).resolves.toEqual({ error: { status: 0, message: 'offline' } });
  });
});
