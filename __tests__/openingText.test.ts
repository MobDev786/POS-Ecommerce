import { openingText, opensTodayText } from '../src/features/merchants/openingText';

describe('openingText', () => {
  it('gives the closing time while open', () => {
    expect(openingText({ isOpen: true, closesAt: '23:55' })).toBe('Open until 23:55');
  });

  it('says open now when the store gives no hours', () => {
    expect(openingText({ isOpen: true })).toBe('Open now');
  });

  it('gives the opening time of a store opening later today', () => {
    expect(openingText({ isOpen: false, opensAt: '17:00', opensToday: true })).toBe('Closed now · opens at 17:00');
    expect(opensTodayText({ isOpen: false, opensAt: '17:00', opensToday: true })).toBe('opens at 17:00');
  });

  it('says closed for a store that opens on another day', () => {
    expect(openingText({ isOpen: false, opensAt: '10:00', opensToday: false })).toBe('Closed');
    expect(opensTodayText({ isOpen: false, opensAt: '10:00', opensToday: false })).toBeNull();
  });
});
