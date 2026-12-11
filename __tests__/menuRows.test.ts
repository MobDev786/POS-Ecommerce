import { buildMenuRows, sectionAtOffset } from '../src/features/merchants/menuRows';
import type { MenuSection, Product, SectionId } from '../src/types';

const p = (id: string) => ({ id }) as Product;
const section = (id: string, ...ids: string[]): MenuSection => ({
  id: id as SectionId,
  name: `Name ${id}`,
  products: ids.map(p),
});
const SECTIONS = [section('burgers', 'b1', 'b2', 'b3'), section('pizza', 'p1'), section('empty')];

describe('buildMenuRows', () => {
  it('shows an empty menu in place of the tabs when no section has products', () => {
    const empty = buildMenuRows([section('empty'), section('also-empty')], 1);
    expect(empty.rows.map(row => row.key)).toEqual(['header', 'empty']);
    expect(empty.tabsIndex).toBe(-1);
    expect(buildMenuRows([], 2).rows.map(row => row.key)).toEqual(['header', 'empty']);
  });

  it('runs every section one after another under the header and the tabs', () => {
    const { rows } = buildMenuRows(SECTIONS, 1);
    expect(rows.map(row => row.key)).toEqual([
      'header',
      'tabs',
      'title:burgers',
      'items:burgers:0',
      'items:burgers:1',
      'items:burgers:2',
      'title:pizza',
      'items:pizza:0',
    ]);
  });

  it('pairs products into grid rows, the last one possibly short', () => {
    const { rows } = buildMenuRows(SECTIONS, 2);
    const burgerRows = rows.filter(row => row.kind === 'items' && row.sectionId === 'burgers');
    expect(burgerRows.map(row => (row.kind === 'items' ? row.products.map(x => x.id) : []))).toEqual([
      ['b1', 'b2'],
      ['b3'],
    ]);
  });

  it("indexes each section's title, and keeps the tabs at index 1 to pin them", () => {
    const { titleIndex, tabsIndex } = buildMenuRows(SECTIONS, 1);
    expect(tabsIndex).toBe(1);
    expect(titleIndex).toEqual({ burgers: 2, pizza: 6 });
  });
});

describe('sectionAtOffset', () => {
  const menu = buildMenuRows(SECTIONS, 1);
  // Where each title row was laid out, by row index (burgers at 2, pizza at 6).
  const tops = new Map([
    [2, 1000],
    [6, 2500],
  ]);

  it('is the last section whose title has reached the line under the tabs', () => {
    expect(sectionAtOffset(menu.titleIndex, tops, 1000)).toBe('burgers');
    expect(sectionAtOffset(menu.titleIndex, tops, 2499)).toBe('burgers');
    expect(sectionAtOffset(menu.titleIndex, tops, 2500)).toBe('pizza');
    expect(sectionAtOffset(menu.titleIndex, tops, 9000)).toBe('pizza');
  });

  it('is none above the first title', () => {
    expect(sectionAtOffset(menu.titleIndex, tops, 400)).toBeUndefined();
  });

  it('ignores titles not laid out yet', () => {
    expect(sectionAtOffset(menu.titleIndex, new Map([[2, 1000]]), 9000)).toBe('burgers');
  });
});
