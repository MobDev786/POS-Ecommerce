/**
 * The thumb of a scroll bar drawn along a list `track` tall (the list's own
 * height): as long as the share of the list in view, never shorter than
 * `minSize`, and as far down the track as the list is scrolled. Null when
 * the whole list fits. Runs on the UI thread too.
 */
export function scrollThumb(
  track: number,
  content: number,
  offset: number,
  minSize: number,
): { size: number; at: number } | null {
  'worklet';
  if (track <= 0 || content <= track + 1) {
    return null;
  }
  const size = Math.min(track, Math.max(minSize, (track * track) / content));
  const progress = Math.min(1, Math.max(0, offset / (content - track)));
  return { size, at: progress * (track - size) };
}
