import {
  tableEntered,
  welcomeShown,
  shouldShowWelcome,
  resetWelcomeSeen,
} from '../src/features/dineIn/welcomeSeen';

describe('welcome seen flag (memory only, per table)', () => {
  beforeEach(resetWelcomeSeen);

  it('shows the welcome on a table-link entry', () => {
    tableEntered('a:1:39');
    expect(shouldShowWelcome('a:1:39')).toBe(true);
  });

  it('does not show it again for the same entry (in-app navigation)', () => {
    tableEntered('a:1:39');
    welcomeShown('a:1:39');
    expect(shouldShowWelcome('a:1:39')).toBe(false);
  });

  it('shows it again on a fresh entry to the same table', () => {
    tableEntered('a:1:39');
    welcomeShown('a:1:39');
    tableEntered('a:1:39');
    expect(shouldShowWelcome('a:1:39')).toBe(true);
  });

  it('keeps tables apart', () => {
    tableEntered('a:1:39');
    welcomeShown('a:1:39');
    tableEntered('a:1:40');
    expect(shouldShowWelcome('a:1:40')).toBe(true);
    expect(shouldShowWelcome('a:1:39')).toBe(false);
  });

  it('never shows it without an entry', () => {
    expect(shouldShowWelcome('a:1:39')).toBe(false);
  });
});
