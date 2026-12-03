import {
  dineInReducer,
  linkHandled,
  linkReceived,
  selectActiveTable,
  selectPendingLink,
  TABLE_SESSION_TTL_MS,
  tableEnded,
  tableStarted,
  type DineInState,
  type TableSession,
} from '../src/features/dineIn/dineInSlice';
import type { MerchantId } from '../src/types';

const STARTED = 1_800_000_000_000;

const tableA: TableSession = {
  tableId: 39,
  floorId: 20,
  siteHash: 'D5FaTazsmwM^',
  storeRequestID: 351,
  outletId: 1,
  businessTypeId: 4,
  merchantId: '4.351.1' as MerchantId,
  restaurantName: 'mc',
  coordinates: null,
  startedAt: STARTED,
};

const tableB: TableSession = { ...tableA, tableId: 12, floorId: null, startedAt: STARTED + 1000 };

const run = (...actions: Parameters<typeof dineInReducer>[1][]): DineInState =>
  actions.reduce(dineInReducer, dineInReducer(undefined, { type: '@@init' }));

const root = (dineIn: DineInState) => ({ dineIn });

describe('dineIn slice', () => {
  it('keeps a table active until its time is up', () => {
    const state = root(run(tableStarted(tableA)));
    expect(selectActiveTable(state, STARTED + TABLE_SESSION_TTL_MS - 1)).toEqual(tableA);
  });

  it('drops a table once it has expired', () => {
    const state = root(run(tableStarted(tableA)));
    expect(selectActiveTable(state, STARTED + TABLE_SESSION_TTL_MS + 1)).toBeNull();
  });

  it('expires a table four hours after the scan', () => {
    const state = root(run(tableStarted(tableA)));
    const hour = 60 * 60 * 1000;
    expect(selectActiveTable(state, STARTED + 4 * hour - 1)).toEqual(tableA);
    expect(selectActiveTable(state, STARTED + 4 * hour + 1)).toBeNull();
  });

  it('lets a new table replace the current one', () => {
    const state = root(run(tableStarted(tableA), tableStarted(tableB)));
    expect(selectActiveTable(state, STARTED + 2000)).toEqual(tableB);
  });

  it('ends a table', () => {
    expect(run(tableStarted(tableA), tableEnded()).table).toBeNull();
  });

  it('holds a received link until it is handled', () => {
    const link = { kind: 'broken' } as const;
    expect(selectPendingLink(root(run(linkReceived(link))))).toEqual(link);
    expect(run(linkReceived(link), linkHandled()).pendingLink).toBeNull();
  });

  it('leaves the table alone when a store-only link arrives', () => {
    const storeLink = {
      kind: 'store',
      link: { storeId: 351, outletId: 1, businessTypeId: 4, tableId: 0, floorId: null },
    } as const;
    expect(run(tableStarted(tableA), linkReceived(storeLink)).table).toEqual(tableA);
  });
});
