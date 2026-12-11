import { remoteRequest, RemoteError } from '../src/services/remote/httpClient';

const endpoint = { path: '/Sell/PostMainSale', version: 'v1' as const };

describe('remoteRequest', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it('turns a plain-text server error into a RemoteError with its status', async () => {
    globalThis.fetch = jest.fn(async () => ({
      ok: false,
      status: 404,
      text: async () => 'System.InvalidOperationException: The exception handler ...',
    })) as unknown as typeof fetch;

    const call = remoteRequest({ endpoint, body: {}, token: 'expired' });
    await expect(call).rejects.toBeInstanceOf(RemoteError);
    await expect(call).rejects.toMatchObject({ status: 404, message: 'Something went wrong. Please try again.' });
  });
});
