import { OFFERED_LANGUAGES, type Language } from './languages';
import { matchLanguage } from './deviceLanguage';

export type PickerLanguage = Language & { secondary: string };
export type PickerSection = { id: 'suggested' | 'all' | 'results'; items: PickerLanguage[] };

/** Lower case, accents dropped: "Français" is found by "francais". */
export const foldText = (text: string) =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const MAX_SUGGESTED = 4;

/** Listed first under All languages, whatever is selected. */
const PINNED_FIRST = 'mt';

/**
 * The picker's lists, as on the web: with no search, the current language and
 * the phone's (at most 4) as Suggested, then every other one; with a search,
 * the matches, those with a word starting with it first. Each language's
 * second line is its name in the current language, else its English name.
 */
export function languageSections({
  query,
  current,
  deviceTags,
  nameIn,
}: {
  query: string;
  current: string;
  deviceTags: readonly string[];
  /** The language's name in the current language, or '' when unknown. */
  nameIn: (code: string) => string;
}): PickerSection[] {
  const all = OFFERED_LANGUAGES.map(language => {
    const local = nameIn(language.code);
    return {
      ...language,
      secondary: local && local !== language.native ? local : language.english,
      haystack: foldText([language.native, language.english, local, language.code].join(' ')),
    };
  });
  const strip = ({ haystack: _haystack, ...language }: (typeof all)[number]): PickerLanguage => language;

  const search = foldText(query.trim());
  if (search) {
    const items = all
      .filter(language => language.haystack.includes(search))
      .map(language => ({
        language,
        starts: language.haystack.split(' ').some(word => word.startsWith(search)),
      }))
      .sort((a, b) => Number(b.starts) - Number(a.starts))
      .map(({ language }) => strip(language));
    return [{ id: 'results', items }];
  }

  const suggestedCodes = [
    ...new Set([current, ...deviceTags.map(tag => matchLanguage(tag)).filter((c): c is string => Boolean(c))]),
  ].slice(0, MAX_SUGGESTED);
  const suggested = suggestedCodes
    .map(code => all.find(language => language.code === code))
    .filter((language): language is (typeof all)[number] => Boolean(language));
  return [
    { id: 'suggested', items: suggested.map(strip) },
    {
      id: 'all',
      items: all
        .filter(language => !suggestedCodes.includes(language.code))
        // Maltese leads: the app is Malta's first.
        .sort((a, b) => Number(b.code === PINNED_FIRST) - Number(a.code === PINNED_FIRST))
        .map(strip),
    },
  ];
}
