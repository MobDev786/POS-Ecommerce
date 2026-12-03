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

export type TableLinkResult =
  | { ok: true; table: TableLink }
  | { ok: false; reason: 'not-a-table-link' | 'invalid' };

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

/** Only a positive whole number is an id; anything else reads as missing. */
const toId = (value: string | null | undefined): number => {
  // The backend sometimes suffixes ids ("39&&_abc"); the web reads up to "&&".
  const head = String(value ?? '').split('&&', 1)[0].trim();
  if (!/^\d+$/.test(head)) {
    return 0;
  }
  const id = Number(head);
  return Number.isSafeInteger(id) && id > 0 ? id : 0;
};

/** Minimal query-string reader; URLSearchParams is incomplete on Hermes. */
function readQuery(query: string): Map<string, string> {
  const pairs = new Map<string, string>();
  for (const part of query.replace(/^\?/, '').split('&')) {
    if (!part) {
      continue;
    }
    const [rawKey, ...rest] = part.split('=');
    const decode = (s: string) => decodeURIComponent(s.replace(/\+/g, ' '));
    try {
      pairs.set(decode(rawKey).toLowerCase(), decode(rest.join('=')));
    } catch {
      // A malformed escape drops that pair, not the whole query.
    }
  }
  return pairs;
}

/** Decrypts a `q` payload into its table, or throws. */
export function decryptTablePayload(payload: string, key: string = env.dineIn.qrKey): TableLink {
  const bytes = base64UrlToBytes(payload);
  if (bytes.length <= IV_BYTES + TAG_BYTES) {
    throw new Error('Payload too short');
  }

  const cipher = gcm(sha256(utf8ToBytes(key)), bytes.slice(0, IV_BYTES));
  const query = readQuery(bytesToUtf8(cipher.decrypt(bytes.slice(IV_BYTES))));

  const table: TableLink = {
    storeId: toId(query.get('storeid')),
    outletId: toId(query.get('outletid')),
    businessTypeId: toId(query.get('businessid')),
    tableId: toId(query.get('tableid')),
    floorId: toId(query.get('floorid')) || null,
  };

  // A table code that does not say which store and which table is useless.
  if (!table.storeId || !table.tableId) {
    throw new Error('Payload is missing its store or table');
  }

  return table;
}

/**
 * Reads any URL the app was opened with. Returns `not-a-table-link` for links
 * that are simply something else, so callers can ignore those quietly, and
 * `invalid` for a table link that is damaged, forged or out of date.
 */
export function parseTableLink(url: string): TableLinkResult {
  const match = /^https?:\/\/([^/?#]+)(\/[^?#]*)?(\?[^#]*)?/i.exec(url.trim());
  if (!match) {
    return { ok: false, reason: 'not-a-table-link' };
  }

  const [, host, path = '/', query = ''] = match;
  const isTablePath = path.replace(/\/+$/, '') === env.dineIn.linkPath;
  if (host.toLowerCase() !== env.dineIn.linkHost || !isTablePath) {
    return { ok: false, reason: 'not-a-table-link' };
  }

  const payload = readQuery(query).get('q');
  if (!payload) {
    return { ok: false, reason: 'invalid' };
  }

  try {
    return { ok: true, table: decryptTablePayload(payload) };
  } catch {
    return { ok: false, reason: 'invalid' };
  }
}
