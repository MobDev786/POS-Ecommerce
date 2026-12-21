import { showsBrandFallback } from '../src/components/ui/appImageSource';

describe('showsBrandFallback (AppImage shows the Buzztill logo)', () => {
  it('when the API sent no picture', () => {
    expect(showsBrandFallback({ uri: '' }, false)).toBe(true);
    expect(showsBrandFallback({ uri: '   ' }, false)).toBe(true);
    expect(showsBrandFallback({}, false)).toBe(true);
  });

  it('when the picture failed to load', () => {
    expect(showsBrandFallback({ uri: 'https://img/a.jpg' }, true)).toBe(true);
  });

  it('never for a picture that is there, or for bundled art', () => {
    expect(showsBrandFallback({ uri: 'https://img/a.jpg' }, false)).toBe(false);
    expect(showsBrandFallback(42, false)).toBe(false);
  });
});
