import { fillCount } from '../src/components/ui/skeletonFillCount';

describe('fillCount', () => {
  it('repeats a placeholder until it reaches the bottom of the screen', () => {
    // 800 tall, rows of 100 with 12 between: 8 rows reach 884, past the bottom.
    expect(fillCount(800, 100, 12)).toBe(8);
  });

  it('adds another row as soon as the screen is a pixel taller than the rows cover', () => {
    expect(fillCount(448, 100, 12)).toBe(4);
    expect(fillCount(449, 100, 12)).toBe(5);
  });

  it('always shows at least one, however tall the placeholder', () => {
    expect(fillCount(300, 1000, 12)).toBe(1);
  });
});
