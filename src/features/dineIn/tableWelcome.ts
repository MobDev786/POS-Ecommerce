/**
 * The welcome a table QR link opens with, as on the web: two coins — call a
 * waiter, or view the menu. These are its rules, apart from how it is drawn,
 * so they can be tested and kept in step with the web.
 */

import type { Proximity } from './proximity';

export type CallCoinState = 'preparing' | 'idle' | 'sending' | 'sent' | 'again' | 'error';

export type CoinTone = 'copper' | 'navy' | 'green' | 'ember';

export type CoinIcon = 'spinner' | 'bell' | 'tick' | 'retry' | 'cutlery';

/** An i18n key under callWaiter.* (shared with the web) or app.callWaiter.* */
export type WelcomeKey = `callWaiter.${string}` | `app.callWaiter.${string}`;

export type CallCoinView = {
  tone: CoinTone;
  /** Written round the rim. */
  ring: WelcomeKey;
  icon: CoinIcon;
  /** Under the icon: "Table 39", or the seconds left of the cooldown. */
  caption: 'table' | 'seconds';
  title: WelcomeKey;
  hint: WelcomeKey;
  /** The expanding rings that mark the suggested action. */
  halo: boolean;
  disabled: boolean;
};

export type CallCoinInput = {
  /** The restaurant is loaded and the diner is confirmed at it. */
  ready: boolean;
  /** Re-checking the location before a call goes out. */
  isLocating: boolean;
  isCalling: boolean;
  /** A call went through and its cooldown is running. */
  isOnTheWay: boolean;
  /** An earlier call's timer ran out, so the diner is asked to call again. */
  hasLapsedCall: boolean;
  error: string | null;
};

export function callCoinState({
  ready,
  isLocating,
  isCalling,
  isOnTheWay,
  hasLapsedCall,
  error,
}: CallCoinInput): CallCoinState {
  if (isOnTheWay) {
    return 'sent';
  }
  if (isLocating || isCalling) {
    return 'sending';
  }
  if (!ready) {
    return 'preparing';
  }
  if (error) {
    return 'error';
  }
  return hasLapsedCall ? 'again' : 'idle';
}

export const CALL_COIN: Record<CallCoinState, CallCoinView> = {
  preparing: {
    tone: 'copper',
    ring: 'callWaiter.preparing',
    icon: 'spinner',
    caption: 'table',
    title: 'callWaiter.callOption',
    hint: 'callWaiter.preparing',
    halo: false,
    disabled: true,
  },
  idle: {
    tone: 'copper',
    ring: 'callWaiter.tapToCall',
    icon: 'bell',
    caption: 'table',
    title: 'callWaiter.callOption',
    hint: 'callWaiter.callOptionHint',
    halo: true,
    disabled: false,
  },
  sending: {
    tone: 'copper',
    ring: 'callWaiter.sending',
    icon: 'spinner',
    caption: 'table',
    title: 'callWaiter.sending',
    hint: 'callWaiter.sendingHint',
    halo: false,
    disabled: true,
  },
  sent: {
    tone: 'green',
    ring: 'callWaiter.onTheWay',
    icon: 'tick',
    caption: 'seconds',
    title: 'callWaiter.onTheWay',
    hint: 'callWaiter.onTheWayHint',
    halo: false,
    disabled: true,
  },
  again: {
    tone: 'copper',
    ring: 'app.callWaiter.tapToCallAgain',
    icon: 'bell',
    caption: 'table',
    title: 'app.callWaiter.callAgain',
    hint: 'app.callWaiter.callAgainHint',
    halo: true,
    disabled: false,
  },
  error: {
    tone: 'ember',
    ring: 'callWaiter.tapToRetry',
    icon: 'retry',
    caption: 'table',
    title: 'callWaiter.retry',
    hint: 'callWaiter.errorHint',
    halo: true,
    disabled: false,
  },
};

/** Once a waiter is coming, the menu is the next step, so it gets the halo. */
export const menuCoinHalo = (state: CallCoinState): boolean => state === 'sent';

/** Where screen-reader focus starts when the welcome opens. */
export const welcomeFocus = (state: CallCoinState): 'call' | 'menu' =>
  state === 'sent' ? 'menu' : 'call';

/** The ring is r = 76 in a 200 viewBox; a 12.5 pt capital runs about 8.4 wide. */
const RING_CIRCUMFERENCE = 2 * Math.PI * 76;
const GLYPH_WIDTH = 8.4;

/** How many times a rim phrase fits round the coin, as the web computes it. */
export const ringRepeat = (unit: string): number =>
  Math.max(1, Math.floor(RING_CIRCUMFERENCE / (unit.length * GLYPH_WIDTH)));

/** The rim text: "TEXT  •  " repeated as many times as fits. */
export function ringLine(text: string): string {
  const unit = `${text.toUpperCase()}  •  `;
  return unit.repeat(ringRepeat(unit));
}

/** Each coin is announced as "{title}. {hint}". */
export const coinLabel = (title: string, hint: string): string => `${title}. ${hint}`;

export type ArrivalSheet = 'none' | 'checking' | 'welcome' | 'gate';

/**
 * Which sheet a table shows. The options (call a waiter, order to the table)
 * appear only once the customer is confirmed at the restaurant: until the
 * location check is back it says it is checking, and a failed check shows the
 * gate in their place.
 */
export function arrivalSheet({
  choiceOpen,
  gateOpen,
  result,
}: {
  choiceOpen: boolean;
  gateOpen: boolean;
  result: Proximity | null;
}): ArrivalSheet {
  if (result && !result.ok && (choiceOpen || gateOpen)) {
    return 'gate';
  }
  if (!choiceOpen) {
    return 'none';
  }
  return result ? 'welcome' : 'checking';
}

export type WaiterCardState = 'hidden' | 'onTheWay' | 'again' | 'calling' | 'error';

export type WaiterCardInput = {
  /** A call went through and its timer is running. */
  isOnTheWay: boolean;
  /** A call's timer ran out lately, with no waiter yet. */
  hasLapsedCall: boolean;
  /** Re-checking the location or sending a call. */
  isCalling: boolean;
  error: string | null;
  /** Closed by the diner since the last call's timer ran out. */
  dismissed: boolean;
};

/**
 * The floating card over the menu once a waiter is called: it counts down
 * while the waiter comes, then offers another call. Before any call has gone
 * through it stays hidden: the first call, and its error, are the sheet's.
 */
export function waiterCardState({
  isOnTheWay,
  hasLapsedCall,
  isCalling,
  error,
  dismissed,
}: WaiterCardInput): WaiterCardState {
  if (isOnTheWay) {
    return 'onTheWay';
  }
  if (!hasLapsedCall || dismissed) {
    return 'hidden';
  }
  if (isCalling) {
    return 'calling';
  }
  return error ? 'error' : 'again';
}
