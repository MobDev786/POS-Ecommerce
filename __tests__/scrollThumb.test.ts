import { scrollThumb } from '../src/features/voiceOrder/components/scrollThumb';

describe('scrollThumb', () => {
  it('is not needed when everything fits', () => {
    expect(scrollThumb(300, 300, 0, 20)).toBeNull();
    expect(scrollThumb(300, 200, 0, 20)).toBeNull();
  });

  it('is as long as the share of the list in view, and starts at the top', () => {
    expect(scrollThumb(200, 400, 0, 20)).toEqual({ size: 100, at: 0 });
  });

  it('reaches the bottom of the track at the end of the list', () => {
    expect(scrollThumb(200, 400, 200, 20)).toEqual({ size: 100, at: 100 });
    expect(scrollThumb(200, 400, 100, 20)).toEqual({ size: 100, at: 50 });
  });

  it('stays big enough to see on a long list', () => {
    expect(scrollThumb(100, 10000, 0, 20)?.size).toBe(20);
  });

  it('stays on the track when the list bounces past its ends', () => {
    expect(scrollThumb(200, 400, -30, 20)?.at).toBe(0);
    expect(scrollThumb(200, 400, 260, 20)?.at).toBe(100);
  });
});
