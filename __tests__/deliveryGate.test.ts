import { deliveryOrderStop, withAccountContact } from '../src/features/checkout/deliveryGate';

const valid = { addressLine1: '12 Triq il-Kbira', recipientPhone: '+356 7912 3456' };
const noPhone = { ...valid, recipientPhone: '' };

describe('deliveryOrderStop (what Place order needs first)', () => {
  it('asks a guest for an address before asking them to sign in', () => {
    expect(deliveryOrderStop({ address: undefined, signedIn: false })).toEqual({ kind: 'add-address' });
  });

  it('asks for a fix to a wrongly filled address before sign-in', () => {
    expect(deliveryOrderStop({ address: { ...valid, recipientPhone: '79x' }, signedIn: false })).toEqual({
      kind: 'fix-address',
      error: 'phone-invalid',
    });
  });

  it('asks a guest with a good address to sign in, last', () => {
    expect(deliveryOrderStop({ address: valid, signedIn: false })).toEqual({ kind: 'sign-in' });
  });

  it('asks a guest whose address has no phone to sign in, not for a phone', () => {
    expect(deliveryOrderStop({ address: noPhone, signedIn: false })).toEqual({ kind: 'sign-in' });
  });

  it('lets a signed-in customer with a good address through', () => {
    expect(deliveryOrderStop({ address: valid, signedIn: true })).toBeNull();
  });

  it("uses the account's number when the address has none", () => {
    expect(deliveryOrderStop({ address: noPhone, signedIn: true, accountPhone: '+35679123456' })).toBeNull();
  });

  it('asks for a phone when neither the address nor the account has one', () => {
    expect(deliveryOrderStop({ address: noPhone, signedIn: true, accountPhone: ' ' })).toEqual({
      kind: 'fix-address',
      error: 'phone-missing',
    });
  });
});

describe('withAccountContact (who the rider calls)', () => {
  const user = { firstName: 'Sam', lastName: 'Borg', phone: '+35679123456' };

  it("fills an address's empty name and phone from the account", () => {
    expect(withAccountContact({ recipientName: '', recipientPhone: ' ' }, user)).toEqual({
      recipientName: 'Sam Borg',
      recipientPhone: '+35679123456',
    });
  });

  it("keeps the address's own name and phone", () => {
    expect(withAccountContact({ recipientName: 'Mum', recipientPhone: '+35699000000' }, user)).toEqual({
      recipientName: 'Mum',
      recipientPhone: '+35699000000',
    });
  });

  it('leaves the address as it is without an account', () => {
    expect(withAccountContact({ recipientName: '', recipientPhone: '' }, null)).toEqual({
      recipientName: '',
      recipientPhone: '',
    });
  });
});
