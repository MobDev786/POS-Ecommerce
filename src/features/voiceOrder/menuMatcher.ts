import type { Product } from '../../types';
import { MAX_QUANTITY } from './voiceOrderReducer';
import type { OrderParser, VoiceItem } from './voiceOrderTypes';

/**
 * Reads a spoken order against the restaurant's menu, on the phone: no AI
 * and nothing sent anywhere. English and Maltese.
 *
 *   "Two chicken burgers, one large fries with no salt, and a mint lemonade"
 *
 * Quantities come before the item (digits or words); "no X" / "without X" /
 * "mingħajr X" after it is a note. An item is the menu name that covers the
 * most of what was said; a single word that fits several items is skipped
 * rather than guessed. An item said partway is finished by the words after
 * it that sound like the rest of its name ("chicken burger with price" is
 * Chicken Burger Fries).
 *
 * What fits nothing, or fits several items, is offered back as "Did you
 * mean…?" (`suggestItems`).
 */

const NUMBERS = new Map<string, number>(Object.entries({
  a: 1, an: 1, one: 1, single: 1, two: 2, couple: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
  eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
  sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20,
  // Maltese, written without its accents (see `normalise`).
  wiehed: 1, wahda: 1, tnejn: 2, zewg: 2, tlieta: 3, tliet: 3, erbgha: 4, erba: 4, hamsa: 5, hames: 5,
  sitta: 6, sitt: 6, sebgha: 7, seba: 7, tmienja: 8, tmien: 8, disgha: 9, disa: 9, ghaxra: 10, ghaxar: 10,
}));

/** The quantity a word says, if it says one. */
const quantityOf = (word: string): number | undefined => (/^\d+$/.test(word) ? Number(word) : NUMBERS.get(word));

/** Words that start a note about the item just said. */
const WITHOUT = new Set(['no', 'without', 'minus', 'minghajr', 'bla']);
/** Words that end one item or note and move on to the next. */
const JOINERS = new Set([',', 'and', 'u', 'plus', 'also', 'then']);
/** Left out of a note ("no salt at all", "without the onions"). */
const NOTE_FILLER = new Set(['the', 'any', 'a', 'at', 'all', 'il', 'l']);
/** Between an item said partway and the rest of its name ("chicken burger with fries"). */
const LINKS = new Set(['with', 'and', 'n', 'plus', 'bil', 'ma', 'u']);
/** Said around an order, not part of it: never a reason to suggest an item. */
const CHATTER = new Set([
  'i', 'id', 'im', 'ill', 'would', 'like', 'want', 'wanna', 'please', 'can', 'could', 'may', 'have', 'get',
  'got', 'give', 'me', 'us', 'we', 'my', 'some', 'for', 'to', 'of', 'the', 'with', 'order', 'just', 'also',
  'it', 'that', 'this', 'those', 'these', 'oh', 'um', 'uh', 'erm', 'yes', 'yeah', 'ok', 'okay', 'thanks',
  'thank', 'you', 'will', 'be', 'is', 'are', 'more', 'another', 'other', 'too', 'go', 'take', 'need', 'gonna',
  // Maltese, without its accents.
  'nixtieq', 'irrid', 'nista', 'jekk', 'joghgbok', 'grazzi', 'ta', 'xi', 'ghandi', 'ghandek', 'iva', 'ukoll',
]);
/** Not part of what identifies a menu item. */
const NAME_FILLER = new Set(['the', 'a', 'of', 'with', 'and', 'x', '&']);
const MEASURE = /^\d+([.,]\d+)?(ml|cl|l|g|gr|kg|cm|oz|pcs?|pc|inch)?$/;

/** Lower case without accents; Maltese ħ has no decomposition, so it is mapped by hand. */
const normalise = (word: string) =>
  word
    .toLowerCase()
    .replace(/ħ/g, 'h')
    .normalize('NFD')
    .replace(/\p{M}/gu, '');

type Token = { word: string; said: string };

function tokenise(text: string): Token[] {
  return (text.toLowerCase().match(/[\p{L}\p{N}']+|[,.;&]/gu) ?? []).map(said => {
    const bare = said.replace(/'/g, '');
    const word = /^[,.;]$/.test(said) ? ',' : said === '&' ? 'and' : normalise(bare);
    return { word, said };
  });
}

/** Plurals off, so "burgers" meets "burger". */
const stem = (word: string) => (word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word);

function editDistanceAtMostOne(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) {
    return false;
  }
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++edits > 1) {
      return false;
    }
    if (a.length > b.length) {
      i++;
    } else if (b.length > a.length) {
      j++;
    } else {
      i++;
      j++;
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

/** Same word, allowing plurals and, for longer words, one letter off ("kebap"). */
export function sameWord(spoken: string, name: string): boolean {
  const a = stem(spoken);
  const b = stem(name);
  return a === b || (a.length >= 5 && b.length >= 5 && editDistanceAtMostOne(a, b));
}

/** Letters that sound alike share a digit; vowels only keep the sounds either side of them apart. */
const SOUNDS: Record<string, string> = {
  b: '1', f: '1', p: '1', v: '1',
  c: '2', g: '2', j: '2', k: '2', q: '2', s: '2', x: '2', z: '2',
  d: '3', t: '3', l: '4', m: '5', n: '5', r: '6',
};

/** The word's consonant sounds in order: "price" and "fries" are both 162. */
function soundKey(word: string): string {
  let key = '';
  let last = '';
  for (const letter of word.replace(/ph/g, 'f')) {
    const sound = SOUNDS[letter] ?? '';
    if (sound && sound !== last) {
      key += sound;
    }
    last = sound;
  }
  return key;
}

/** Words the recogniser could mistake for each other ("price" for "fries"); not for short words. */
export function soundsLike(a: string, b: string): boolean {
  if (a.length < 4 || b.length < 4) {
    return false;
  }
  const key = soundKey(a);
  return key.length >= 3 && key === soundKey(b);
}

type MenuEntry = { product: Product; words: string[] };

const menuEntry = (product: Product): MenuEntry => ({
  product,
  words: tokenise(product.name)
    .map(token => token.word)
    .filter(word => word !== ',' && !NAME_FILLER.has(word) && !MEASURE.test(word)),
});

/** `next`: the first word of the name not said. */
type Match = { entry: MenuEntry; length: number; coverage: number; next: number };

/** How many spoken words from `start` run through this item's name, in order. */
function runLength(tokens: readonly Token[], start: number, entry: MenuEntry): { length: number; next: number } {
  let length = 0;
  let next = 0;
  while (start + length < tokens.length && next < entry.words.length) {
    const spoken = tokens[start + length].word;
    const at = entry.words.findIndex((word, index) => index >= next && sameWord(spoken, word));
    if (at < 0) {
      break;
    }
    next = at + 1;
    length++;
  }
  return { length, next };
}

function bestMatch(tokens: readonly Token[], start: number, menu: readonly MenuEntry[]): Match | null {
  const matches = menu
    .filter(entry => entry.words.length > 0)
    .map(entry => {
      const { length, next } = runLength(tokens, start, entry);
      return { entry, length, next, coverage: length / entry.words.length };
    })
    .filter(match => match.length > 0)
    .sort((a, b) => b.length - a.length || b.coverage - a.coverage);
  const best = matches[0];
  if (!best) {
    return null;
  }
  if (best.coverage === 1 || best.length >= 2) {
    return best;
  }
  // One word of a longer name: only when no other item has that word, and the
  // next word does not belong to some other item ("large fries" is not "Large Salad").
  if (matches.length !== 1 || best.coverage < 0.5) {
    return null;
  }
  const next = tokens[start + best.length]?.word;
  const pointsElsewhere =
    next !== undefined &&
    !best.entry.words.some(word => sameWord(next, word)) &&
    menu.some(entry => entry !== best.entry && entry.words.some(word => sameWord(next, word)));
  return pointsElsewhere ? null : best;
}

/**
 * Where an item said partway ends: past the words after it that finish its
 * name, straight on or after "with". After "without" only a word that merely
 * sounds like the rest counts ("with fries" heard as "without price"); one
 * that is the rest is meant ("without fries" is a note).
 */
function finishName(tokens: readonly Token[], at: number, match: Match): number {
  const rest = match.entry.words.slice(match.next);
  const link = tokens[at]?.word;
  const misheard = link !== undefined && WITHOUT.has(link);
  const start = link !== undefined && (LINKS.has(link) || misheard) ? at + 1 : at;
  let k = 0;
  while (k < rest.length && start + k < tokens.length) {
    const spoken = tokens[start + k].word;
    const fits = misheard
      ? soundsLike(spoken, rest[k]) && !sameWord(spoken, rest[k])
      : sameWord(spoken, rest[k]) || soundsLike(spoken, rest[k]);
    if (!fits) {
      break;
    }
    k++;
  }
  return k > 0 ? start + k : at;
}

type Heard = { product: Product; words: string[]; quantity: number; removals: string[]; said: string[] };

const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The items heard, and the runs of words that fit nothing (or several things). */
function readOrder(text: string, menu: readonly MenuEntry[]): { heard: Heard[]; unclear: string[][] } {
  const tokens = tokenise(text);
  const heard: Heard[] = [];
  const unclear: string[][] = [];
  let run: string[] | null = null;
  let quantity: number | null = null;
  let current: Heard | null = null;

  let i = 0;
  while (i < tokens.length) {
    const { word } = tokens[i];

    const said = quantityOf(word);
    if (said !== undefined) {
      quantity = said;
      current = null;
      run = null;
      i++;
      continue;
    }

    if (JOINERS.has(word)) {
      quantity = null;
      current = null;
      run = null;
      i++;
      continue;
    }

    if (WITHOUT.has(word) && current) {
      const note = current;
      run = null;
      const starter = tokens[i].said;
      const words: Token[] = [];
      i++;
      while (
        i < tokens.length &&
        !JOINERS.has(tokens[i].word) &&
        !WITHOUT.has(tokens[i].word) &&
        (quantityOf(tokens[i].word) === undefined || NOTE_FILLER.has(tokens[i].word)) &&
        // A word of the item's own name is about it ("chicken burger fries without fries").
        (!bestMatch(tokens, i, menu) || note.words.some(own => sameWord(tokens[i].word, own)))
      ) {
        if (!NOTE_FILLER.has(tokens[i].word)) {
          words.push(tokens[i]);
        }
        i++;
      }
      if (words.length > 0) {
        note.removals.push(words.map(token => token.word).join(' '));
        note.said.push(capitalise([starter, ...words.map(token => token.said)].join(' ')));
      }
      continue;
    }

    const match = bestMatch(tokens, i, menu);
    if (match) {
      current = { product: match.entry.product, words: match.entry.words, quantity: quantity ?? 1, removals: [], said: [] };
      heard.push(current);
      quantity = null;
      run = null;
      i += match.length;
      if (match.coverage < 1) {
        i = finishName(tokens, i, match);
      }
      continue;
    }

    if (word !== ',' && word.length >= 3 && !CHATTER.has(word)) {
      if (!run) {
        run = [];
        unclear.push(run);
      }
      run.push(word);
    }
    i++;
  }
  return { heard, unclear };
}

export function matchOrder(text: string, products: readonly Product[]): VoiceItem[] {
  const { heard } = readOrder(text, products.map(menuEntry));

  // The same item with the same notes is one line.
  const items: VoiceItem[] = [];
  for (const item of heard) {
    const removals = [...item.removals].sort();
    const key = [item.product.id, ...removals].join('|');
    const same = items.find(existing => existing.key === key);
    if (same) {
      same.quantity = Math.min(MAX_QUANTITY, same.quantity + item.quantity);
      continue;
    }
    items.push({
      key,
      productId: item.product.id,
      name: item.product.name,
      unitPrice: item.product.price,
      quantity: Math.min(MAX_QUANTITY, item.quantity),
      ...(removals.length > 0 ? { removals, note: item.said.join(', ') } : {}),
    });
  }
  return items;
}

/** How close a spoken word is to a word of a name: the same, sounds the same, or its start ("lam" of "lamb"). */
function likeness(spoken: string, name: string): number {
  if (sameWord(spoken, name)) {
    return 1;
  }
  if (soundsLike(spoken, name)) {
    return 0.8;
  }
  return name.startsWith(spoken) || (name.length >= 4 && spoken.startsWith(name)) ? 0.6 : 0;
}

/**
 * "Did you mean…?": the menu items closest to the words that matched
 * nothing, or that fit several items ("a burger"), at most `limit`, closest
 * first; then the one the words say most of, then menu order. Items already
 * heard are not offered again. Each comes as one of it, ready to add.
 */
export function suggestItems(text: string, products: readonly Product[], limit = 3): VoiceItem[] {
  const menu = products.map(menuEntry);
  const { heard, unclear } = readOrder(text, menu);
  const spoken = unclear.flat();
  if (spoken.length === 0) {
    return [];
  }
  // By name too: the menu can list the same dish again under another id, as in Lunch and Dinner.
  const dish = (product: Product) => product.name.toLowerCase().replace(/\s+/g, ' ').trim();
  const taken = new Set(heard.map(item => dish(item.product)));
  const offers: { product: Product; score: number; coverage: number }[] = [];
  for (const entry of menu) {
    if (taken.has(dish(entry.product)) || entry.words.length === 0) {
      continue;
    }
    taken.add(dish(entry.product));
    let score = 0;
    let found = 0;
    for (const word of spoken) {
      const best = Math.max(...entry.words.map(name => likeness(word, name)));
      if (best > 0) {
        score += best;
        found++;
      }
    }
    if (score > 0) {
      offers.push({ product: entry.product, score, coverage: Math.min(1, found / entry.words.length) });
    }
  }
  // A stable sort: ties keep menu order.
  return offers
    .sort((a, b) => b.score - a.score || b.coverage - a.coverage)
    .slice(0, limit)
    .map(({ product }) => ({ key: product.id, productId: product.id, name: product.name, unitPrice: product.price, quantity: 1 }));
}

export const createMenuParser = (products: readonly Product[]): OrderParser => ({
  parse: text => matchOrder(text, products),
  suggest: text => suggestItems(text, products),
});
