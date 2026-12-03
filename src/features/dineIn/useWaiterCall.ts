import { useCallback, useEffect, useState } from 'react';

import { useCallWaiterMutation } from './api/dineInApi';
import type { TableSession } from './dineInSlice';
import { WAITER_COOLDOWN_MS, waiterSecondsLeft } from './waiterCooldown';


/**
 * Calls a waiter to the table, then holds the button for WAITER_COOLDOWN_MS
 * with a live countdown so a worried customer cannot page staff ten times.
 */
export function useWaiterCall(table: TableSession | null) {
  const [callWaiter, { isLoading, error, reset }] = useCallWaiterMutation();
  const [until, setUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  const secondsLeft = waiterSecondsLeft(until, now);

  useEffect(() => {
    if (!secondsLeft) {
      return undefined;
    }
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [secondsLeft]);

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
      }).unwrap();
      const sentAt = Date.now();
      setNow(sentAt);
      setUntil(sentAt + WAITER_COOLDOWN_MS);
      return true;
    } catch {
      return false;
    }
  }, [table, isLoading, until, callWaiter, reset]);

  const errorMessage = error
    ? (error as { message?: string }).message || 'Could not reach the restaurant.'
    : null;

  return {
    call,
    isCalling: isLoading,
    /** True from a successful call until the cooldown ends. */
    isOnTheWay: secondsLeft > 0,
    secondsLeft,
    error: errorMessage,
  };
}
