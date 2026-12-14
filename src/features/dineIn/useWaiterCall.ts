import { useCallback, useEffect, useState } from 'react';

import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { t } from '../../i18n/setup';
import { useCallWaiterMutation } from './api/dineInApi';
import { selectWaiterUntil, tableKey, waiterCalled, type TableSession } from './dineInSlice';
import { WAITER_COOLDOWN_MS, waiterCallLapsed, waiterSecondsLeft } from './waiterCooldown';

/**
 * Calls a waiter to the table, then holds the button for WAITER_COOLDOWN_MS
 * with a live countdown so a worried customer cannot page staff ten times.
 * The cooldown is saved per table, so a reload or a re-scan keeps it.
 */
export function useWaiterCall(table: TableSession | null) {
  const dispatch = useAppDispatch();
  const [callWaiter, { isLoading, error, reset }] = useCallWaiterMutation();
  const key = table ? tableKey(table) : '';
  const until = useAppSelector(state => (key ? selectWaiterUntil(state, key) : 0));
  const [now, setNow] = useState(() => Date.now());

  const secondsLeft = waiterSecondsLeft(until, now);

  // One timer, only while a cooldown runs.
  useEffect(() => {
    setNow(Date.now());
    if (!waiterSecondsLeft(until, Date.now())) {
      return undefined;
    }
    const timer = setInterval(() => {
      const tick = Date.now();
      setNow(tick);
      if (tick >= until) {
        clearInterval(timer);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [until]);

  const call = useCallback(async () => {
    if (!table || isLoading || waiterSecondsLeft(until, Date.now())) {
      return false;
    }
    reset();
    try {
      await callWaiter({
        siteHash: table.siteHash,
        tableId: table.tableId,
        floorId: table.floorId,
        outletId: table.outletId,
      }).unwrap();
      const sentAt = Date.now();
      setNow(sentAt);
      dispatch(waiterCalled({ key: tableKey(table), until: sentAt + WAITER_COOLDOWN_MS, now: sentAt }));
      return true;
    } catch {
      return false;
    }
  }, [table, isLoading, until, callWaiter, reset, dispatch]);

  const errorMessage = error
    ? (error as { message?: string }).message || t('app.callWaiter.failed')
    : null;

  return {
    call,
    isCalling: isLoading,
    /** True from a successful call until the cooldown ends. */
    isOnTheWay: secondsLeft > 0,
    /** A call's timer ran out and no waiter came yet: ask to call again. */
    hasLapsedCall: waiterCallLapsed(until, now),
    secondsLeft,
    /** When the current call's timer ends (ms); 0 before any call. */
    endsAt: until,
    totalSeconds: WAITER_COOLDOWN_MS / 1000,
    error: errorMessage,
  };
}
