import {
  dineInReducer,
  linkHandled,
  linkReceived,
  selectActiveTable,
  selectAwayFromTable,
  venueChecked,
  venueGateAsked,
  selectVenueGateAsks,
  selectPendingLink,
  TABLE_SESSION_TTL_MS,
  tableEnded,
  tableKey,
  tableOrderCompleted,
  tableStarted,
  selectWaiterUntil,
  waiterCalled,
  type DineInState,
  type TableSession,
} from '../src/features/dineIn/dineInSlice';
import {
  WAITER_COOLDOWN_MS,
  waiterCallLapsed,
  waiterSecondsLeft,
} from '../src/features/dineIn/waiterCooldown';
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

  it('ends the table once an order placed at it is completed', () => {
    expect(run(tableStarted(tableA), tableOrderCompleted({ siteHash: tableA.siteHash, tableId: 39 })).table).toBeNull();
    // The siteHash as the order hub spells it, "+" read as a space.
    expect(run(tableStarted({ ...tableA, siteHash: 'a+b' }), tableOrderCompleted({ siteHash: 'a b', tableId: 39 })).table).toBeNull();
  });

  it('keeps the table when the completed order was placed at another one', () => {
    expect(run(tableStarted(tableA), tableOrderCompleted({ siteHash: tableA.siteHash, tableId: 40 })).table).toEqual(tableA);
    expect(run(tableStarted(tableA), tableOrderCompleted({ siteHash: 'other', tableId: 39 })).table).toEqual(tableA);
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

describe('waiter call cooldown, per table', () => {
  const until = STARTED + 60_000;

  it('keys a table by store, floor and table', () => {
    expect(tableKey(tableA)).toBe('D5FaTazsmwM^:20:39');
    expect(tableKey(tableB)).toBe('D5FaTazsmwM^:-:12');
  });

  it('remembers when the cooldown ends for that table only', () => {
    const state = root(run(waiterCalled({ key: tableKey(tableA), until, now: STARTED })));
    expect(selectWaiterUntil(state, tableKey(tableA))).toBe(until);
    expect(selectWaiterUntil(state, tableKey(tableB))).toBe(0);
  });

  it('survives the table being started again (a re-scan)', () => {
    const state = root(
      run(
        tableStarted(tableA),
        waiterCalled({ key: tableKey(tableA), until, now: STARTED }),
        tableStarted(tableA),
      ),
    );
    expect(selectWaiterUntil(state, tableKey(tableA))).toBe(until);
  });

  it('starts a fresh landing at "Call the waiter" once the last call ran out', () => {
    const state = root(
      run(
        waiterCalled({ key: tableKey(tableA), until, now: STARTED }),
        tableStarted({ ...tableA, startedAt: until + 5_000 }),
      ),
    );
    expect(selectWaiterUntil(state, tableKey(tableA))).toBe(0);
  });

  it('drops cooldowns that are over when another call is saved', () => {
    const state = run(
      waiterCalled({ key: tableKey(tableB), until, now: STARTED }),
      waiterCalled({ key: tableKey(tableA), until: until + 120_000, now: until + 60_000 }),
    );
    expect(Object.keys(state.waiterCalls)).toEqual([tableKey(tableA)]);
  });

  it('starts a fresh 30 seconds when the diner calls again after the timer ran out', () => {
    const key = tableKey(tableA);
    const firstEnd = STARTED + WAITER_COOLDOWN_MS;
    const later = firstEnd + 5_000;
    const state = root(
      run(
        waiterCalled({ key, until: firstEnd, now: STARTED }),
        waiterCalled({ key, until: later + WAITER_COOLDOWN_MS, now: later }),
      ),
    );
    const savedUntil = selectWaiterUntil(state, key);
    expect(waiterSecondsLeft(savedUntil, later)).toBe(30);
    expect(waiterCallLapsed(savedUntil, later)).toBe(false);
    expect(waiterCallLapsed(savedUntil, later + WAITER_COOLDOWN_MS)).toBe(true);
  });
});

describe('at the venue or not', () => {
  const now = STARTED + 1000;
  const other = '9.9.9' as MerchantId;

  it('holds ordering at the table until the customer is confirmed there', () => {
    expect(selectAwayFromTable(root(run(tableStarted(tableA))), tableA.merchantId, now)).toBe(true);
    expect(selectAwayFromTable(root(run(tableStarted(tableA), venueChecked(false))), tableA.merchantId, now)).toBe(true);
    expect(selectAwayFromTable(root(run(tableStarted(tableA), venueChecked(true))), tableA.merchantId, now)).toBe(false);
  });

  it('never holds another restaurant, or anyone without a table', () => {
    expect(selectAwayFromTable(root(run(tableStarted(tableA), venueChecked(false))), other, now)).toBe(false);
    expect(selectAwayFromTable(root(run(venueChecked(false))), tableA.merchantId, now)).toBe(false);
  });

  it('checks again for a new table, and forgets the check when the table ends', () => {
    expect(run(tableStarted(tableA), venueChecked(true), tableStarted(tableB)).venue).toBe('unknown');
    expect(run(tableStarted(tableA), venueChecked(true), tableEnded()).venue).toBe('unknown');
  });

  it('counts each ask to show the location check', () => {
    const state = run(venueGateAsked(), venueGateAsked());
    expect(selectVenueGateAsks(root(state))).toBe(2);
  });
});
