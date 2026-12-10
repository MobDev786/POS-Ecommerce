import { trimAddress, validateAddress } from '../src/features/addresses/addressRules';
import {
  addressDeleted,
  addressesReducer,
  addressSaved,
  defaultAddressChosen,
  selectAddresses,
  GUEST_ADDRESS_OWNER,
  selectDefaultAddress,
  type AddressesState,
} from '../src/features/addresses/addressesSlice';
import { sessionStarted } from '../src/features/auth/authSlice';
import type { DeliveryAddress } from '../src/features/addresses/addressRules';

const address = (overrides: Partial<DeliveryAddress> = {}): DeliveryAddress => ({
  id: 'a1',
  label: 'Home',
  recipientName: 'Sam',
  recipientPhone: '+356 7912 3456',
  addressLine1: '12 Triq il-Kbira',
  addressLine2: '',
  city: 'Sliema',
  postalCode: '',
  notes: '',
  latitude: null,
  longitude: null,
  isDefault: false,
  ...overrides,
});

describe('validateAddress', () => {
  it('needs a street line', () => {
    expect(validateAddress(address({ addressLine1: '  ' }))).toEqual({ ok: false, error: 'address-missing' });
  });

  it('takes an address without a phone (the account number is used at Place order)', () => {
    expect(validateAddress(address({ recipientPhone: ' ' }))).toEqual({ ok: true });
  });

  it('still refuses a phone that is filled in wrong', () => {
    expect(validateAddress(address({ recipientPhone: '79x12345' }))).toEqual({ ok: false, error: 'phone-invalid' });
  });

  it('wants 7 to 15 digits', () => {
    expect(validateAddress(address({ recipientPhone: '123456' })).ok).toBe(false);
    expect(validateAddress(address({ recipientPhone: '1234567' })).ok).toBe(true);
    expect(validateAddress(address({ recipientPhone: '123456789012345' })).ok).toBe(true);
    expect(validateAddress(address({ recipientPhone: '1234567890123456' })).ok).toBe(false);
  });

  it('accepts the punctuation the web accepts', () => {
    expect(validateAddress(address({ recipientPhone: '+356 (79) 12-34.56' })).ok).toBe(true);
  });
});

describe('trimAddress', () => {
  it('trims every text field', () => {
    expect(trimAddress(address({ label: ' Home ', addressLine1: ' 12 Main St ', notes: ' Ring ' }))).toMatchObject({
      label: 'Home',
      addressLine1: '12 Main St',
      notes: 'Ring',
    });
  });
});

describe('addresses slice', () => {
  const save = (state: AddressesState | undefined, userId: string, a: DeliveryAddress) =>
    addressesReducer(state, addressSaved({ userId, address: a }));
  const root = (state: AddressesState) => ({ addresses: state });

  it('makes the first address the default', () => {
    const state = save(undefined, 'u1', address());
    expect(selectDefaultAddress(root(state), 'u1')?.id).toBe('a1');
  });

  it('moves the default when another is chosen', () => {
    let state = save(undefined, 'u1', address());
    state = save(state, 'u1', address({ id: 'a2', label: 'Work' }));
    expect(selectDefaultAddress(root(state), 'u1')?.id).toBe('a1');
    state = addressesReducer(state, defaultAddressChosen({ userId: 'u1', id: 'a2' }));
    expect(selectAddresses(root(state), 'u1').map(a => [a.id, a.isDefault])).toEqual([
      ['a1', false],
      ['a2', true],
    ]);
  });

  it('updates an address saved again with the same id', () => {
    let state = save(undefined, 'u1', address());
    state = save(state, 'u1', address({ city: 'Valletta' }));
    expect(selectAddresses(root(state), 'u1')).toHaveLength(1);
    expect(selectDefaultAddress(root(state), 'u1')).toMatchObject({ city: 'Valletta', isDefault: true });
  });

  it('promotes the next address when the default is deleted', () => {
    let state = save(undefined, 'u1', address());
    state = save(state, 'u1', address({ id: 'a2' }));
    state = addressesReducer(state, addressDeleted({ userId: 'u1', id: 'a1' }));
    expect(selectDefaultAddress(root(state), 'u1')?.id).toBe('a2');
  });

  it("never shows one user's addresses to another", () => {
    const state = save(undefined, 'u1', address());
    expect(selectAddresses(root(state), 'u2')).toEqual([]);
    expect(selectDefaultAddress(root(state), 'u2')).toBeUndefined();
  });
});

describe('guest addresses', () => {
  const save = (state: AddressesState | undefined, userId: string, a: DeliveryAddress) =>
    addressesReducer(state, addressSaved({ userId, address: a }));
  const root = (state: AddressesState) => ({ addresses: state });
  const signIn = (state: AddressesState, id: string) =>
    addressesReducer(
      state,
      sessionStarted({ accessToken: 't', user: { id, firstName: 'Sam', lastName: 'B', email: 'sam@example.com' } }),
    );

  it('keeps a guest address on the phone', () => {
    const state = save(undefined, GUEST_ADDRESS_OWNER, address());
    expect(selectDefaultAddress(root(state), GUEST_ADDRESS_OWNER)?.id).toBe('a1');
  });

  it("moves the guest's addresses to the account that signs in, as its default when it had none", () => {
    let state = save(undefined, GUEST_ADDRESS_OWNER, address());
    state = signIn(state, 'u1');
    expect(selectDefaultAddress(root(state), 'u1')?.id).toBe('a1');
    expect(selectAddresses(root(state), GUEST_ADDRESS_OWNER)).toEqual([]);
  });

  it('makes the address just added the default for this order, keeping the saved ones', () => {
    let state = save(undefined, 'u1', address({ id: 'old' }));
    state = save(state, GUEST_ADDRESS_OWNER, address({ id: 'new' }));
    state = signIn(state, 'u1');
    expect(selectAddresses(root(state), 'u1').map(a => [a.id, a.isDefault])).toEqual([
      ['old', false],
      ['new', true],
    ]);
  });

  it('changes nothing for a sign-in without guest addresses', () => {
    let state = save(undefined, 'u1', address({ id: 'old' }));
    state = signIn(state, 'u1');
    expect(selectAddresses(root(state), 'u1').map(a => a.id)).toEqual(['old']);
  });
});
