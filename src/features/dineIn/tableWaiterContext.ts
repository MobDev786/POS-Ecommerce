import { createContext, useContext } from 'react';

/**
 * The table's waiter call, shared by the table (which owns the call and its
 * location check) with the floating card over the menu.
 */
export type TableWaiter = {
  secondsLeft: number;
  totalSeconds: number;
  isOnTheWay: boolean;
  hasLapsedCall: boolean;
  /** Re-checking the location or sending a call. */
  isCalling: boolean;
  error: string | null;
  /** When the last call's timer ends (epoch ms); 0 with no call. */
  until: number;
  /** Re-checks the location, then calls; a failed check raises the gate. */
  call: () => void;
};

export const TableWaiterContext = createContext<TableWaiter | null>(null);

/** The table's waiter call, or null off a table. */
export const useTableWaiter = () => useContext(TableWaiterContext);
