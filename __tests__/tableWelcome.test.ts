import { waiterCopy, TABLE_WELCOME } from '../src/features/dineIn/tableWelcome';

const base = { tableId: 39, isCalling: false, isOnTheWay: false, secondsLeft: 0, error: null };

describe('waiterCopy', () => {
  it('offers to call a waiter, as the web does', () => {
    expect(waiterCopy(base)).toEqual({
      title: 'Call a waiter',
      subtitle: 'A member of staff will come to your table',
      disabled: false,
      isError: false,
    });
  });

  it('holds the button while the call is being sent', () => {
    expect(waiterCopy({ ...base, isCalling: true })).toMatchObject({ title: 'Calling…', disabled: true });
  });

  it('says help is coming and counts down before another call', () => {
    expect(waiterCopy({ ...base, isOnTheWay: true, secondsLeft: 42 })).toEqual({
      title: 'Waiter on the way',
      subtitle: 'You can call again in 42s',
      disabled: true,
      isError: false,
    });
  });

  it('shows a failed call and lets the guest try again', () => {
    expect(waiterCopy({ ...base, error: 'Could not reach the restaurant.' })).toEqual({
      title: 'Try again',
      subtitle: 'Could not reach the restaurant.',
      disabled: false,
      isError: true,
    });
  });
});

describe('TABLE_WELCOME copy', () => {
  it('matches the web', () => {
    expect(TABLE_WELCOME.pill(39)).toBe('TABLE 39');
    expect(TABLE_WELCOME.title).toBe('Welcome! You are seated');
    expect(TABLE_WELCOME.question).toBe('HOW CAN WE HELP?');
    expect(TABLE_WELCOME.menuTitle).toBe('View menu');
    expect(TABLE_WELCOME.menuSubtitle).toBe('Browse dishes and order from your table');
    expect(TABLE_WELCOME.waiterRing).toBe('TAP TO CALL A WAITER');
    expect(TABLE_WELCOME.menuRing).toBe('TAP TO VIEW THE MENU');
  });
});
