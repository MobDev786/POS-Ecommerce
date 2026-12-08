import en from '../src/i18n/locales/en.json';
import {
  CALL_COIN,
  callCoinState,
  coinLabel,
  menuCoinHalo,
  ringLine,
  ringRepeat,
  welcomeFocus,
  type CallCoinInput,
} from '../src/features/dineIn/tableWelcome';

const idle: CallCoinInput = {
  ready: true,
  isLocating: false,
  isCalling: false,
  isOnTheWay: false,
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

  it('shows an error until the next try', () => {
    expect(callCoinState({ ...idle, error: 'Could not reach the restaurant.' })).toBe('error');
  });

  it('prefers sending over a stale error while retrying', () => {
    expect(callCoinState({ ...idle, isCalling: true, error: 'old' })).toBe('sending');
  });
});

describe('CALL_COIN', () => {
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
    const keys = new Set(Object.keys(en.callWaiter).map(key => `callWaiter.${key}`));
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
