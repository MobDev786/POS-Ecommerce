import type { MenuSection, Product, SectionId } from '../../types';

/**
 * The merchant screen as one continuous list: the header, the section tabs
 * (pinned while scrolling), then every section's title and products in turn,
 * so the end of one section runs straight into the next. A store with nothing
 * to order gets one 'empty' row under the header instead, and no tabs.
 */
export type MenuRow =
  | { kind: 'header'; key: 'header' }
  | { kind: 'tabs'; key: 'tabs' }
  | { kind: 'empty'; key: 'empty' }
  | { kind: 'title'; key: string; sectionId: SectionId; name: string }
  | { kind: 'items'; key: string; sectionId: SectionId; products: readonly Product[] };

export function buildMenuRows(
  sections: readonly MenuSection[],
  columns: number,
): { rows: MenuRow[]; tabsIndex: number; titleIndex: Partial<Record<SectionId, number>> } {
  const rows: MenuRow[] = [
    { kind: 'header', key: 'header' },
    { kind: 'tabs', key: 'tabs' },
  ];
  const titleIndex: Partial<Record<SectionId, number>> = {};

  for (const section of sections) {
    if (section.products.length === 0) {
      continue;
    }
    titleIndex[section.id] = rows.length;
    rows.push({ kind: 'title', key: `title:${section.id}`, sectionId: section.id, name: section.name });
    for (let start = 0, row = 0; start < section.products.length; start += columns, row++) {
      rows.push({
        kind: 'items',
        key: `items:${section.id}:${row}`,
        sectionId: section.id,
        products: section.products.slice(start, start + columns),
      });
    }
  }

  if (rows.length === 2) {
    return { rows: [rows[0], { kind: 'empty', key: 'empty' }], tabsIndex: -1, titleIndex };
  }
  return { rows, tabsIndex: 1, titleIndex };
}

/**
 * The section being read: the last one whose title has scrolled up to `offset`
 * (the line just under the pinned tabs). Positions come from layout, so a row
 * hidden behind the tabs never counts as being read.
 */
export function sectionAtOffset(
  titleIndex: Partial<Record<SectionId, number>>,
  titleTops: ReadonlyMap<number, number>,
  offset: number,
): SectionId | undefined {
  let current: { id: SectionId; top: number } | undefined;
  for (const [id, index] of Object.entries(titleIndex) as [SectionId, number][]) {
    const top = titleTops.get(index);
    if (top !== undefined && top <= offset && (!current || top > current.top)) {
      current = { id, top };
    }
  }
  return current?.id;
}
