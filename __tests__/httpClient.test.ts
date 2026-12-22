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

  const answer = (status: number, body: string) =>
    (jest.fn(async () => ({ ok: false, status, text: async () => body })) as unknown as typeof fetch);

  it('reads an HTML error page as the service being out of service (503): a deploy or a broken server', async () => {
    // Seen live while the API was being deployed: every call answered this page.
    globalThis.fetch = answer(
      500,
      '<!DOCTYPE html>\n<html><head><title>Internal Server Error</title></head><body><h2>ConfigurationErrorsException</h2></body></html>',
    );
    await expect(remoteRequest({ endpoint, body: {}, token: null })).rejects.toMatchObject({ status: 503 });

    globalThis.fetch = answer(502, '<html><body><h1>502 Bad Gateway</h1></body></html>');
    await expect(remoteRequest({ endpoint, body: {}, token: null })).rejects.toMatchObject({ status: 503 });
  });

  it('keeps a plain-text or JSON 500 a failure of that one request', async () => {
    globalThis.fetch = answer(500, 'System.Exception: Token expired');
    await expect(remoteRequest({ endpoint, body: {}, token: null })).rejects.toMatchObject({ status: 500 });

    globalThis.fetch = answer(500, '{"msgCode":"ERROR","msgDescription":"Bad input"}');
    await expect(remoteRequest({ endpoint, body: {}, token: null })).rejects.toMatchObject({ status: 500, message: 'Bad input' });
  });
});
