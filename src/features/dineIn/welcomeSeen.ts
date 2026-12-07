/**
 * Whether the table welcome has shown for the current entry to a table.
 *
 * Memory only, per table: every fresh entry (a scan, or a cold start through
 * the link) shows it again, but moving around the app and back does not.
 */
const waiting = new Set<string>();

/** One seat: the restaurant, floor and table (the store's siteHash is not known yet at the link). */
export const seatKey = ({
  merchantId,
  floorId,
  tableId,
}: {
  merchantId: string;
  floorId: number | null;
  tableId: number;
}): string => `${merchantId}:${floorId ?? '-'}:${tableId}`;

/** A table link has just landed on this table. */
export function tableEntered(key: string): void {
  waiting.add(key);
}

export function shouldShowWelcome(key: string): boolean {
  return waiting.has(key);
}

/** The welcome opened for this entry; it will not open again until the next. */
export function welcomeShown(key: string): void {
  waiting.delete(key);
}

/** For tests. */
export function resetWelcomeSeen(): void {
  waiting.clear();
}
