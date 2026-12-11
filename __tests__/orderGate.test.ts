import { footerNotice, shouldResumeAfterSignIn } from '../src/features/promotions/orderGate';

describe('footerNotice', () => {
  it('shows the promotions notice while they are not ready, even over an old error', () => {
    expect(footerNotice('error', "We couldn't check your basket")).toBe('promotions');
    expect(footerNotice('loading', 'Something failed')).toBe('promotions');
  });

  it('shows the error once promotions are ready, otherwise the secure note', () => {
    expect(footerNotice('ready', 'Something failed')).toBe('error');
    expect(footerNotice('ready', null)).toBe('secure');
  });
});

describe('shouldResumeAfterSignIn', () => {
  const back = { awaiting: true, isFocused: true, hasSession: true, status: 'ready' as const };

  it('resumes once back, signed in, with promotions ready', () => {
    expect(shouldResumeAfterSignIn(back)).toBe(true);
  });

  it('waits while promotions reload after sign-in, so no order goes out without its discounts', () => {
    expect(shouldResumeAfterSignIn({ ...back, status: 'loading' })).toBe(false);
    expect(shouldResumeAfterSignIn({ ...back, status: 'error' })).toBe(false);
  });

  it('does nothing unless an order was waiting on sign-in', () => {
    expect(shouldResumeAfterSignIn({ ...back, awaiting: false })).toBe(false);
    expect(shouldResumeAfterSignIn({ ...back, hasSession: false })).toBe(false);
    expect(shouldResumeAfterSignIn({ ...back, isFocused: false })).toBe(false);
  });
});
