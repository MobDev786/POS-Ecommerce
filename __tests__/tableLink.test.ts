import { decryptTablePayload, parseTableLink, toId } from '../src/features/dineIn/tableLink';

// A real code from a restaurant table, as printed.
const SAMPLE_PAYLOAD =
  'oEIONm3qs0fOk0yg5lCsfx3u585XzdqG8DbJgQ2eSTO1_XGyfXHt48Eg6GiPMCFfZaI4isCCpOTtUAbwQZW3r9opYCwCfIS5EdoMawVvReBmaFl7fg';
const BASE = 'https://order.dakarpos.com/mt';
const SAMPLE_URL = `${BASE}?q=${SAMPLE_PAYLOAD}`;

const SAMPLE_LINK = {
  storeId: 351,
  outletId: 1,
  businessTypeId: 4,
  floorId: 20,
  tableId: 39,
};

describe('decryptTablePayload', () => {
  it('decrypts a printed table code to its query string', () => {
    const values = decryptTablePayload(SAMPLE_PAYLOAD);
    expect(Object.fromEntries(values)).toEqual({
      storeid: '351',
      outletid: '1',
      businessid: '4',
      floorid: '20',
      tableid: '39',
    });
  });

  it('rejects a code encrypted under another key', () => {
    expect(() => decryptTablePayload(SAMPLE_PAYLOAD, 'some-other-key')).toThrow();
  });
});

describe('parseTableLink', () => {
  it('reads an encrypted table link', () => {
    expect(parseTableLink(SAMPLE_URL)).toEqual({ kind: 'table', link: SAMPLE_LINK });
  });

  it('reads a plain link the same way', () => {
    expect(
      parseTableLink(`${BASE}?storeid=351&outletid=1&businessid=4&floorid=20&tableid=39`),
    ).toEqual({ kind: 'table', link: SAMPLE_LINK });
  });

  it('accepts the alias names in any case', () => {
    expect(
      parseTableLink(`${BASE}?storeRequestID=351&OutletID=1&businessTypeID=4&TableId=39&FLOORID=20`),
    ).toEqual({ kind: 'table', link: SAMPLE_LINK });
  });

  it('prefers the token over the URL params', () => {
    expect(parseTableLink(`${SAMPLE_URL}&tableid=5`)).toEqual({ kind: 'table', link: SAMPLE_LINK });
  });

  it('ignores the lang param and a trailing slash', () => {
    expect(parseTableLink(`${BASE}/?lang=mt&q=${SAMPLE_PAYLOAD}`)).toEqual({
      kind: 'table',
      link: SAMPLE_LINK,
    });
  });

  it('treats a link without a table as a store link, dropping the floor', () => {
    expect(parseTableLink(`${BASE}?storeid=351&outletid=1&floorid=20`)).toEqual({
      kind: 'store',
      link: { storeId: 351, outletId: 1, businessTypeId: 0, floorId: null, tableId: 0 },
    });
  });

  it('calls an undecryptable token broken', () => {
    expect(parseTableLink(`${BASE}?q=%%%`)).toEqual({ kind: 'broken' });
    expect(parseTableLink(`${BASE}?q=${SAMPLE_PAYLOAD.slice(0, -10)}`)).toEqual({ kind: 'broken' });
  });

  it('calls a tampered token broken', () => {
    // A middle character: the last one can sit in discarded padding bits.
    const at = 40;
    const swapped = SAMPLE_PAYLOAD[at] === 'A' ? 'B' : 'A';
    const tampered = `${SAMPLE_PAYLOAD.slice(0, at)}${swapped}${SAMPLE_PAYLOAD.slice(at + 1)}`;
    expect(parseTableLink(`${BASE}?q=${tampered}`)).toEqual({ kind: 'broken' });
  });

  it('reports a link with no store', () => {
    expect(parseTableLink(`${BASE}?outletid=1&tableid=39`)).toEqual({ kind: 'missing-store' });
    expect(parseTableLink(BASE)).toEqual({ kind: 'missing-store' });
  });

  it('counts a non-numeric table id as missing', () => {
    expect(parseTableLink(`${BASE}?storeid=351&tableid=1e3`)).toMatchObject({ kind: 'store' });
  });

  it('ignores links that are not table links', () => {
    for (const url of [
      'https://order.dakarpos.com/en/restaurants',
      `https://example.com/mt?q=${SAMPLE_PAYLOAD}`,
      'buzztill://home',
      '',
    ]) {
      expect(parseTableLink(url)).toEqual({ kind: 'not-a-table-link' });
    }
  });
});

describe('toId', () => {
  it('reads the number before a && suffix', () => {
    expect(toId('37&&_abc')).toBe(37);
  });

  it.each(['1e3', '2.5', '-5', 'abc', '', '9007199254740993'])('treats %p as missing', value => {
    expect(toId(value)).toBe(0);
  });
});
