/**
 * How many copies of a placeholder `itemHeight` tall, `gap` apart, it takes
 * to reach the bottom of a screen `screenHeight` tall: never fewer than one.
 */
export const fillCount = (screenHeight: number, itemHeight: number, gap: number): number =>
  Math.max(1, Math.ceil(screenHeight / (itemHeight + gap)));
