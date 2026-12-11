import { highlightParts } from '../src/features/search/highlight';

describe('highlightParts', () => {
  it('marks the start of each word that the term begins', () => {
    expect(highlightParts('Vanilla Ice Cream', 'ice')).toEqual([
      { text: 'Vanilla ', match: false },
      { text: 'Ice', match: true },
      { text: ' Cream', match: false },
    ]);
  });

  it('marks every term word, whatever the case', () => {
    expect(highlightParts('Iced Latte', 'LAT ice')).toEqual([
      { text: 'Ice', match: true },
      { text: 'd ', match: false },
      { text: 'Lat', match: true },
      { text: 'te', match: false },
    ]);
  });

  it('leaves a word alone when the term is only inside it', () => {
    expect(highlightParts('Fried Rice', 'ice')).toEqual([{ text: 'Fried Rice', match: false }]);
  });

  it('returns the text unmarked for a blank term', () => {
    expect(highlightParts('Burger', ' ')).toEqual([{ text: 'Burger', match: false }]);
  });
});
