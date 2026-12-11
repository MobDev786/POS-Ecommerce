import { locateAddress, locateCardState, type LocateDeps } from '../src/features/addresses/locateAddress';

const FIX = { ok: true as const, fix: { coords: { latitude: 35.91, longitude: 14.5 }, accuracy: 20 } };

const answer = (status: number, json: unknown) =>
  Promise.resolve({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(json) } as Response);

function deps(overrides: Partial<LocateDeps> = {}): LocateDeps {
  return {
    permission: () => Promise.resolve('precise'),
    position: () => Promise.resolve(FIX),
    fetch: () => answer(200, { address: { house_number: '12', road: 'Triq il-Kbira', city: 'Sliema' } }),
    lookupTimeoutMs: 50,
    ...overrides,
  };
}

describe('locateAddress', () => {
  it('fills the street from the lookup', async () => {
    const result = await locateAddress(deps());
    expect(result).toEqual({
      latitude: 35.91,
      longitude: 14.5,
      lookup: 'ok',
      fields: { addressLine1: '12 Triq il-Kbira', addressLine2: '', city: 'Sliema', postalCode: '' },
    });
  });

  it('hands over the coordinates before the lookup starts', async () => {
    const seen: string[] = [];
    await locateAddress(
      deps({
        fetch: () => {
          seen.push('lookup');
          return answer(200, { address: {} });
        },
      }),
      () => seen.push('coordinates'),
    );
    expect(seen).toEqual(['coordinates', 'lookup']);
  });

  it('asks for a fresh reading', async () => {
    const position = jest.fn(() => Promise.resolve(FIX));
    await locateAddress(deps({ position }));
    expect(position).toHaveBeenCalledWith(0);
  });

  it('identifies the app, and nothing else, to the lookup', async () => {
    const fetch = jest.fn((_url: string, _init?: RequestInit) => answer(200, { address: {} }));
    await locateAddress(deps({ fetch }));
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe(
      'https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=35.91&lon=14.5&zoom=18&addressdetails=1',
    );
    expect(init?.headers).toEqual({ Accept: 'application/json', 'User-Agent': 'Buzztill-Mobile/1.0' });
  });

  it('says when no street was found', async () => {
    const result = await locateAddress(deps({ fetch: () => answer(200, { address: { city: 'Sliema' } }) }));
    expect(result).toMatchObject({ lookup: 'no-street', fields: { city: 'Sliema' } });
  });

  it('keeps the coordinates when the lookup answers with an error', async () => {
    const result = await locateAddress(deps({ fetch: () => answer(503, {}) }));
    expect(result).toEqual({ latitude: 35.91, longitude: 14.5, lookup: 'failed', fields: null });
  });

  it('gives up on a lookup that never answers', async () => {
    const result = await locateAddress(
      deps({
        fetch: (_url, init) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
          }),
      }),
    );
    expect(result).toMatchObject({ lookup: 'failed', fields: null });
  });

  it('reports a refused, a blocked, a switched-off and a slow location apart', async () => {
    expect(await locateAddress(deps({ permission: () => Promise.resolve('denied') }))).toBe('denied');
    expect(await locateAddress(deps({ permission: () => Promise.resolve('blocked') }))).toBe('blocked');
    expect(await locateAddress(deps({ position: () => Promise.resolve({ ok: false, reason: 'off' }) }))).toBe('off');
    expect(await locateAddress(deps({ position: () => Promise.resolve({ ok: false, reason: 'timeout' }) }))).toBe(
      'timeout',
    );
  });

  it('treats a refusal from the phone itself as blocked: only settings can undo it', async () => {
    expect(
      await locateAddress(deps({ position: () => Promise.resolve({ ok: false, reason: 'denied' }) })),
    ).toBe('blocked');
  });
});

describe('locateAddress with only approximate location', () => {
  const approximate = { permission: () => Promise.resolve('approximate' as const) };

  it('still uses a rough fix when one comes', async () => {
    expect(await locateAddress(deps(approximate))).toMatchObject({ latitude: 35.91, lookup: 'ok' });
  });

  it('asks for precise location when no fix comes', async () => {
    const timeout = { position: () => Promise.resolve({ ok: false as const, reason: 'timeout' as const }) };
    const off = { position: () => Promise.resolve({ ok: false as const, reason: 'off' as const }) };
    expect(await locateAddress(deps({ ...approximate, ...timeout }))).toBe('imprecise');
    expect(await locateAddress(deps({ ...approximate, ...off }))).toBe('imprecise');
  });
});

describe('locateCardState', () => {
  it('is finding while a lookup runs, even over a saved spot', () => {
    expect(locateCardState(true, null)).toBe('locating');
    expect(locateCardState(true, 35.9)).toBe('locating');
  });

  it('is found once the address holds coordinates, including 0', () => {
    expect(locateCardState(false, 35.9)).toBe('found');
    expect(locateCardState(false, 0)).toBe('found');
  });

  it('is idle with no coordinates', () => {
    expect(locateCardState(false, null)).toBe('idle');
  });
});
