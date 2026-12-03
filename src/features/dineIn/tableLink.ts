import { gcm } from '@noble/ciphers/aes';
import { sha256 } from '@noble/hashes/sha256';

import { env } from '../../config/env';

/**
 * Table QR codes.
 *
 * A code printed on a restaurant table is
 *   https://order.dakarpos.com/mt?q=<base64url payload>
 * and the payload is AES-256-GCM: a 12-byte IV, then the ciphertext and its
 * 16-byte tag, under the key SHA-256(env.dineIn.qrKey). It decrypts to a query
 * string such as
 *   storeid=351&outletid=1&businessid=4&floorid=20&tableid=39
 *
 * This mirrors the web storefront's decoder, so a printed code means the same
 * table in either client. Pure functions only: no React, no I/O — the caller
 * decides what to do with the table.
 */

/** Where a scanned code seats the customer. */
export type TableLink = {
  storeId: number;
  outletId: number;
  businessTypeId: number;
  tableId: number;
  /** Absent on codes printed without a floor plan. */
  floorId: number | null;
};

/**
 * What an opened URL turned out to be.
 *
 * - `table`: a store and a table — the dine-in flow.
 * - `store`: a store with no table — open the restaurant normally.
 * - `broken`: a `q` token that does not decrypt (damaged, forged, expired).
 * - `missing-store`: a table link that names no store.
 * - `not-a-table-link`: some other URL, for other handlers.
 */
export type ParsedLink =
  | { kind: 'table'; link: TableLink }
  | { kind: 'store'; link: TableLink }
  | { kind: 'broken' }
  | { kind: 'missing-store' }
  | { kind: 'not-a-table-link' };

const IV_BYTES = 12;
const TAG_BYTES = 16;

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** base64url → bytes. Written out because Hermes's atob is not guaranteed. */
/* eslint-disable no-bitwise -- base64 decoding is bit packing by definition */
function base64UrlToBytes(input: string): Uint8Array {
  const clean = input.replace(/-/g, '+').replace(/_/g, '/').replace(/[=]+$/, '');
  if (!/^[A-Za-z0-9+/]*$/.test(clean) || clean.length % 4 === 1) {
    throw new Error('Not base64');
  }

  const bytes = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let buffer = 0;
  let bits = 0;
  let index = 0;

  for (const char of clean) {
    buffer = (buffer << 6) | BASE64_ALPHABET.indexOf(char);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes[index++] = (buffer >> bits) & 0xff;
    }
  }

  return bytes;
}
/* eslint-enable no-bitwise */

/*
 * UTF-8 by way of URI escaping. noble's own helpers use TextEncoder and
 * TextDecoder, which Hermes does not reliably provide — and a missing global
 * would only fail on a device, never under Jest.
 */
const utf8ToBytes = (text: string): Uint8Array => {
  const escaped = encodeURIComponent(text);
  const bytes: number[] = [];
  for (let i = 0; i < escaped.length; i++) {
    if (escaped[i] === '%') {
      bytes.push(parseInt(escaped.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      bytes.push(escaped.charCodeAt(i));
    }
  }
  return Uint8Array.from(bytes);
};

const bytesToUtf8 = (bytes: Uint8Array): string =>
  decodeURIComponent(
    Array.from(bytes, byte => `%${byte.toString(16).padStart(2, '0')}`).join(''),
  );

/**
 * Only a positive whole number is an id; anything else reads as missing (0).
 * The backend suffixes ids ("37&&_<guid>"), so only the part before "&&"
 * counts — "1e3", "2.5", "-5" and unsafe integers are all missing.
 */
export const toId = (value: string | null | undefined): number => {
  const head = String(value ?? '').split('&&', 1)[0].trim();
  if (!/^\d+$/.test(head)) {
    return 0;
  }
  const id = Number(head);
  return Number.isSafeInteger(id) && id > 0 ? id : 0;
};

/**
 * Minimal query-string reader with lower-cased keys; URLSearchParams is
 * incomplete on Hermes. A value with a malformed escape is kept raw, so a
 * mangled `q` reads as a broken token rather than as no token at all.
 */
function readQuery(query: string): Map<string, string> {
  const pairs = new Map<string, string>();
  const decode = (s: string) => {
    try {
      return decodeURIComponent(s.replace(/\+/g, ' '));
    } catch {
      return s;
    }
  };
  for (const part of query.replace(/^\?/, '').split('&')) {
    if (!part) {
      continue;
    }
    const [rawKey, ...rest] = part.split('=');
    pairs.set(decode(rawKey).toLowerCase(), decode(rest.join('=')));
  }
  return pairs;
}

/** Decrypts a `q` token into its parameters (lower-cased keys), or throws. */
export function decryptTablePayload(
  payload: string,
  key: string = env.dineIn.qrKey,
): Map<string, string> {
  const bytes = base64UrlToBytes(payload);
  if (bytes.length <= IV_BYTES + TAG_BYTES) {
    throw new Error('Payload too short');
  }

  const cipher = gcm(sha256(utf8ToBytes(key)), bytes.slice(0, IV_BYTES));
  return readQuery(bytesToUtf8(cipher.decrypt(bytes.slice(IV_BYTES))));
}

/** Accepted names per value, lower-case; the web reads the same set. */
const ALIASES = {
  storeId: ['storeid', 'storerequestid'],
  outletId: ['outletid'],
  businessTypeId: ['businessid', 'businesstypeid'],
  tableId: ['tableid'],
  floorId: ['floorid'],
} as const;

/**
 * Reads any URL the app was opened with, the way the web storefront does:
 * each value from the decrypted token first, then from the URL's own params.
 */
export function parseTableLink(url: string): ParsedLink {
  const match = /^https?:\/\/([^/?#]+)(\/[^?#]*)?(\?[^#]*)?/i.exec(url.trim());
  if (!match) {
    return { kind: 'not-a-table-link' };
  }

  const [, host, path = '/', query = ''] = match;
  const isTablePath = path.replace(/\/+$/, '') === env.dineIn.linkPath;
  if (host.toLowerCase() !== env.dineIn.linkHost || !isTablePath) {
    return { kind: 'not-a-table-link' };
  }

  const params = readQuery(query);
  const token = params.get('q');

  let decrypted = new Map<string, string>();
  if (token) {
    try {
      decrypted = decryptTablePayload(token);
    } catch {
      return { kind: 'broken' };
    }
  }

  const read = (names: readonly string[]) => {
    for (const source of [decrypted, params]) {
      for (const name of names) {
        const id = toId(source.get(name));
        if (id) {
          return id;
        }
      }
    }
    return 0;
  };

  const tableId = read(ALIASES.tableId);
  const link: TableLink = {
    storeId: read(ALIASES.storeId),
    outletId: read(ALIASES.outletId),
    businessTypeId: read(ALIASES.businessTypeId),
    tableId,
    // A floor means nothing without a table.
    floorId: tableId ? read(ALIASES.floorId) || null : null,
  };

  if (!link.storeId) {
    return { kind: 'missing-store' };
  }
  return { kind: tableId ? 'table' : 'store', link };
}
