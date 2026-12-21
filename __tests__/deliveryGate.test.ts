import { deliveryOrderStop, shownOrderError, withAccountContact } from '../src/features/checkout/deliveryGate';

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

  it('never asks a signed-in customer for a phone: the account contact goes with the order', () => {
    expect(deliveryOrderStop({ address: noPhone, signedIn: true })).toBeNull();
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

describe('shownOrderError (the message above Place order)', () => {
  const addressError = { message: 'Add your delivery address before placing the order.', about: 'address' as const };

  it('keeps the address message while there is still no address', () => {
    expect(shownOrderError(addressError, undefined)).toBe(addressError.message);
  });

  it('drops the address message once a good address is added', () => {
    expect(shownOrderError(addressError, valid)).toBeNull();
  });

  it('keeps the address message while the address is still wrongly filled', () => {
    expect(shownOrderError(addressError, { ...valid, recipientPhone: '79x' })).toBe(addressError.message);
  });

  it('keeps an order failure whatever the address', () => {
    expect(shownOrderError({ message: 'Menu changed', about: 'order' }, valid)).toBe('Menu changed');
  });

  it('shows nothing when there is no message', () => {
    expect(shownOrderError(null, valid)).toBeNull();
  });
});
