import { deliveryOrderStop } from '../src/features/checkout/deliveryGate';

const valid = { addressLine1: '12 Triq il-Kbira', recipientPhone: '+356 7912 3456' };

describe('deliveryOrderStop (what Place order needs first)', () => {
  it('asks a guest for an address before asking them to sign in', () => {
    expect(deliveryOrderStop({ address: undefined, signedIn: false })).toEqual({ kind: 'add-address' });
  });

  it('asks for a fix to an incomplete address before sign-in', () => {
    expect(deliveryOrderStop({ address: { ...valid, recipientPhone: '' }, signedIn: false })).toEqual({
      kind: 'fix-address',
      error: 'phone-missing',
    });
  });

  it('asks a guest with a good address to sign in, last', () => {
    expect(deliveryOrderStop({ address: valid, signedIn: false })).toEqual({ kind: 'sign-in' });
  });

  it('lets a signed-in customer with a good address through', () => {
    expect(deliveryOrderStop({ address: valid, signedIn: true })).toBeNull();
  });
});
