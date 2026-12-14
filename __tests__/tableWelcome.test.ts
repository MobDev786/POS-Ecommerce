import en from '../src/i18n/locales/en.json';
import appEn from '../src/i18n/locales/app/en.json';
import {
  arrivalSheet,
  CALL_COIN,
  callCoinState,
  coinLabel,
  menuCoinHalo,
  ringLine,
  ringRepeat,
  waiterCardState,
  welcomeFocus,
  type CallCoinInput,
  type WaiterCardInput,
} from '../src/features/dineIn/tableWelcome';

const idle: CallCoinInput = {
  ready: true,
  isLocating: false,
  isCalling: false,
  isOnTheWay: false,
  hasLapsedCall: false,
  error: null,
};

describe('callCoinState', () => {
  it('is preparing until the restaurant and the venue check are ready', () => {
    expect(callCoinState({ ...idle, ready: false })).toBe('preparing');
  });

  it('is idle once ready', () => {
    expect(callCoinState(idle)).toBe('idle');
  });

  it('is sending while locating or while the call is out', () => {
    expect(callCoinState({ ...idle, isLocating: true })).toBe('sending');
    expect(callCoinState({ ...idle, isCalling: true })).toBe('sending');
  });

  it('is sent through the cooldown, whatever else is true', () => {
    expect(callCoinState({ ...idle, isOnTheWay: true, error: 'x' })).toBe('sent');
  });

  it('asks to call again once an earlier call has run its timer', () => {
    expect(callCoinState({ ...idle, hasLapsedCall: true })).toBe('again');
  });

  it('prefers an error over the call-again prompt', () => {
    expect(callCoinState({ ...idle, hasLapsedCall: true, error: 'x' })).toBe('error');
  });

  it('shows an error until the next try', () => {
    expect(callCoinState({ ...idle, error: 'Could not reach the restaurant.' })).toBe('error');
  });

  it('prefers sending over a stale error while retrying', () => {
    expect(callCoinState({ ...idle, isCalling: true, error: 'old' })).toBe('sending');
  });
});

describe('CALL_COIN', () => {
  it('invites a second call, with the halo, when the first has lapsed', () => {
    expect(CALL_COIN.again).toMatchObject({
      tone: 'copper',
      ring: 'app.callWaiter.tapToCallAgain',
      icon: 'bell',
      caption: 'table',
      title: 'app.callWaiter.callAgain',
      hint: 'app.callWaiter.callAgainHint',
      halo: true,
      disabled: false,
    });
    expect(menuCoinHalo('again')).toBe(false);
    expect(welcomeFocus('again')).toBe('call');
  });

  it('matches the brief for each state', () => {
    expect(CALL_COIN.preparing).toMatchObject({
      tone: 'copper',
      ring: 'callWaiter.preparing',
      icon: 'spinner',
      caption: 'table',
      title: 'callWaiter.callOption',
      hint: 'callWaiter.preparing',
      halo: false,
      disabled: true,
    });
    expect(CALL_COIN.idle).toMatchObject({
      tone: 'copper',
      ring: 'callWaiter.tapToCall',
      icon: 'bell',
      title: 'callWaiter.callOption',
      hint: 'callWaiter.callOptionHint',
      halo: true,
      disabled: false,
    });
    expect(CALL_COIN.sending).toMatchObject({
      ring: 'callWaiter.sending',
      icon: 'spinner',
      title: 'callWaiter.sending',
      hint: 'callWaiter.sendingHint',
      halo: false,
      disabled: true,
    });
    expect(CALL_COIN.sent).toMatchObject({
      tone: 'green',
      ring: 'callWaiter.onTheWay',
      icon: 'tick',
      caption: 'seconds',
      title: 'callWaiter.onTheWay',
      hint: 'callWaiter.onTheWayHint',
      halo: false,
      disabled: true,
    });
    expect(CALL_COIN.error).toMatchObject({
      tone: 'ember',
      ring: 'callWaiter.tapToRetry',
      icon: 'retry',
      title: 'callWaiter.retry',
      hint: 'callWaiter.errorHint',
      halo: true,
      disabled: false,
    });
  });

  it('only names keys the English locale has', () => {
    const keys = new Set([
      ...Object.keys(en.callWaiter).map(key => `callWaiter.${key}`),
      ...Object.keys(appEn.callWaiter).map(key => `app.callWaiter.${key}`),
    ]);
    for (const view of Object.values(CALL_COIN)) {
      expect(keys).toContain(view.ring);
      expect(keys).toContain(view.title);
      expect(keys).toContain(view.hint);
    }
  });
});

describe('menuCoinHalo', () => {
  it('lights the menu coin only once a waiter has been called', () => {
    expect(menuCoinHalo('sent')).toBe(true);
    expect(menuCoinHalo('idle')).toBe(false);
    expect(menuCoinHalo('error')).toBe(false);
  });
});

describe('ring text', () => {
  it('repeats as many times as fit: floor(2π·76 / (len·8.4))', () => {
    const unit = 'TAP TO CALL A WAITER  •  ';
    expect(ringRepeat(unit)).toBe(Math.floor((2 * Math.PI * 76) / (unit.length * 8.4)));
    expect(ringRepeat(unit)).toBe(2);
  });

  it('always writes the phrase at least once', () => {
    expect(ringRepeat('X'.repeat(200))).toBe(1);
  });

  it('upper-cases the phrase and joins the repeats with a bullet', () => {
    expect(ringLine('Tap to view the menu')).toBe(
      'TAP TO VIEW THE MENU  •  TAP TO VIEW THE MENU  •  ',
    );
  });
});

describe('coinLabel', () => {
  it('reads "{title}. {hint}"', () => {
    expect(coinLabel('Call a waiter', 'A member of staff will come to your table')).toBe(
      'Call a waiter. A member of staff will come to your table',
    );
  });
});

describe('welcomeFocus', () => {
  it('starts on Call a waiter, or on View menu once a waiter is coming', () => {
    expect(welcomeFocus('idle')).toBe('call');
    expect(welcomeFocus('preparing')).toBe('call');
    expect(welcomeFocus('sent')).toBe('menu');
  });
});

describe('arrivalSheet (location is checked before the table options)', () => {
  const near = { ok: true as const, skipped: false };
  const far = { ok: false as const, reason: 'too-far' as const, distanceMeters: 4000 };
  const base = { choiceOpen: true, gateOpen: false, result: null };

  it('shows the location check, not the options, until the check is back', () => {
    expect(arrivalSheet(base)).toBe('checking');
  });

  it('shows the options once the customer is at the restaurant', () => {
    expect(arrivalSheet({ ...base, result: near })).toBe('welcome');
  });

  it('never shows the options to a customer away from the restaurant', () => {
    expect(arrivalSheet({ ...base, result: far })).toBe('gate');
  });

  it('shows the options after a retry finds the customer there', () => {
    expect(arrivalSheet({ ...base, gateOpen: false, result: near })).toBe('welcome');
  });

  it('keeps the gate up for a failed check after the options are closed', () => {
    expect(arrivalSheet({ choiceOpen: false, gateOpen: true, result: far })).toBe('gate');
  });

  it('shows nothing when nothing is asked for', () => {
    expect(arrivalSheet({ choiceOpen: false, gateOpen: false, result: near })).toBe('none');
    expect(arrivalSheet({ choiceOpen: false, gateOpen: false, result: null })).toBe('none');
  });
});

describe('waiterCardState', () => {
  const quiet: WaiterCardInput = {
    isOnTheWay: false,
    hasLapsedCall: false,
    isCalling: false,
    error: null,
    dismissed: false,
  };

  it('stays hidden until a call has gone through', () => {
    expect(waiterCardState(quiet)).toBe('hidden');
    // A first call's sending and its error belong to the options sheet.
    expect(waiterCardState({ ...quiet, isCalling: true })).toBe('hidden');
    expect(waiterCardState({ ...quiet, error: 'x' })).toBe('hidden');
  });

  it('counts down while the waiter is on the way, even if dismissed before', () => {
    expect(waiterCardState({ ...quiet, isOnTheWay: true })).toBe('onTheWay');
    expect(waiterCardState({ ...quiet, isOnTheWay: true, dismissed: true })).toBe('onTheWay');
  });

  it('asks to call again once the timer has run out', () => {
    expect(waiterCardState({ ...quiet, hasLapsedCall: true })).toBe('again');
  });

  it('shows the second call being sent, then its error', () => {
    expect(waiterCardState({ ...quiet, hasLapsedCall: true, isCalling: true })).toBe('calling');
    expect(waiterCardState({ ...quiet, hasLapsedCall: true, error: 'x' })).toBe('error');
  });

  it('goes away when dismissed after the timer', () => {
    expect(waiterCardState({ ...quiet, hasLapsedCall: true, dismissed: true })).toBe('hidden');
  });
});
