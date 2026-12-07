/**
 * The welcome a table QR link opens with, worded as the web's: who you are
 * seated with, then the two things a guest wants — a waiter, or the menu.
 */
export const TABLE_WELCOME = {
  pill: (tableId: number) => `TABLE ${tableId}`,
  title: 'Welcome! You are seated',
  question: 'HOW CAN WE HELP?',
  waiterRing: 'TAP TO CALL A WAITER',
  menuRing: 'TAP TO VIEW THE MENU',
  menuLabel: 'Menu',
  menuTitle: 'View menu',
  menuSubtitle: 'Browse dishes and order from your table',
} as const;

export type WaiterState = {
  tableId: number;
  isCalling: boolean;
  isOnTheWay: boolean;
  secondsLeft: number;
  error: string | null;
};

export type WaiterCopy = { title: string; subtitle: string; disabled: boolean; isError: boolean };

/** What the waiter disc says, through a call and its cooldown. */
export function waiterCopy({ isCalling, isOnTheWay, secondsLeft, error }: WaiterState): WaiterCopy {
  if (isOnTheWay) {
    return { title: 'Waiter on the way', subtitle: `You can call again in ${secondsLeft}s`, disabled: true, isError: false };
  }
  if (isCalling) {
    return { title: 'Calling…', subtitle: 'A member of staff will come to your table', disabled: true, isError: false };
  }
  if (error) {
    return { title: 'Try again', subtitle: error, disabled: false, isError: true };
  }
  return { title: 'Call a waiter', subtitle: 'A member of staff will come to your table', disabled: false, isError: false };
}
