import { decryptTablePayload, parseTableLink } from '../src/features/dineIn/tableLink';

// A real code from a restaurant table, as printed.
const SAMPLE_PAYLOAD =
  'oEIONm3qs0fOk0yg5lCsfx3u585XzdqG8DbJgQ2eSTO1_XGyfXHt48Eg6GiPMCFfZaI4isCCpOTtUAbwQZW3r9opYCwCfIS5EdoMawVvReBmaFl7fg';
const SAMPLE_URL = `https://order.dakarpos.com/mt?q=${SAMPLE_PAYLOAD}`;

const SAMPLE_TABLE = {
  storeId: 351,
  outletId: 1,
  businessTypeId: 4,
  floorId: 20,
  tableId: 39,
};

describe('table links', () => {
  it('decrypts a printed table code to its store, outlet and table', () => {
    expect(decryptTablePayload(SAMPLE_PAYLOAD)).toEqual(SAMPLE_TABLE);
  });

  it('reads a full table URL', () => {
    expect(parseTableLink(SAMPLE_URL)).toEqual({ ok: true, table: SAMPLE_TABLE });
  });

  it('tolerates a trailing slash and other query params', () => {
    expect(parseTableLink(`https://order.dakarpos.com/mt/?lang=en&q=${SAMPLE_PAYLOAD}`)).toEqual({
      ok: true,
      table: SAMPLE_TABLE,
    });
  });

  it('rejects a code that was tampered with', () => {
    // Flipping one character breaks the GCM tag, which is what stops a guessed
    // or edited code from naming some other table.
    // A middle character: the last one can sit in discarded padding bits.
    const at = 40;
    const swapped = SAMPLE_PAYLOAD[at] === 'A' ? 'B' : 'A';
    const tampered = `${SAMPLE_PAYLOAD.slice(0, at)}${swapped}${SAMPLE_PAYLOAD.slice(at + 1)}`;
    expect(parseTableLink(`https://order.dakarpos.com/mt?q=${tampered}`)).toEqual({
      ok: false,
      reason: 'invalid',
    });
  });

  it('rejects a code encrypted under another key', () => {
    expect(() => decryptTablePayload(SAMPLE_PAYLOAD, 'some-other-key')).toThrow();
  });

  it('calls a table link without a payload invalid', () => {
    expect(parseTableLink('https://order.dakarpos.com/mt')).toEqual({ ok: false, reason: 'invalid' });
    expect(parseTableLink('https://order.dakarpos.com/mt?q=not-base64!')).toEqual({
      ok: false,
      reason: 'invalid',
    });
  });

  it('ignores links that are not table links', () => {
    for (const url of [
      'https://order.dakarpos.com/en/restaurants',
      `https://example.com/mt?q=${SAMPLE_PAYLOAD}`,
      'buzztill://home',
      '',
    ]) {
      expect(parseTableLink(url)).toEqual({ ok: false, reason: 'not-a-table-link' });
    }
  });
});
