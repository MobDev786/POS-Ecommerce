import { bottomPadding } from '../src/utils/bottomPadding';

describe('bottomPadding (room under a docked button)', () => {
  it('keeps a gap above the 3-button navigation bar, not flush against it', () => {
    expect(bottomPadding(48)).toBe(60);
  });

  it('keeps the same gap above a gesture bar', () => {
    expect(bottomPadding(24)).toBe(36);
  });

  it('keeps the floor where the system reserves nothing', () => {
    expect(bottomPadding(0)).toBe(32);
    expect(bottomPadding(0, 16)).toBe(16);
  });

  it('never goes under the floor', () => {
    expect(bottomPadding(10, 32)).toBe(32);
  });
});
