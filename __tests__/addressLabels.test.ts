import {
  ADDRESS_KINDS,
  addressLabelText,
  deliverToText,
  labelForKind,
  labelIcon,
  labelKind,
} from '../src/features/addresses/addressLabels';

describe('labelKind', () => {
  it('reads the saved built-in tokens', () => {
    expect(labelKind('home')).toBe('home');
    expect(labelKind('work')).toBe('work');
    expect(labelKind('apartment')).toBe('apartment');
  });

  it('reads labels saved as words before the options existed, in any case', () => {
    expect(labelKind(' Home ')).toBe('home');
    expect(labelKind('WORK')).toBe('work');
  });

  it('treats any other name as Other', () => {
    expect(labelKind('Gym')).toBe('other');
  });

  it('has no kind for an empty label', () => {
    expect(labelKind('')).toBeNull();
    expect(labelKind('   ')).toBeNull();
  });
});

describe('labelForKind', () => {
  it('saves built-in kinds as tokens, ignoring the typed name', () => {
    expect(labelForKind('home', 'whatever')).toBe('home');
    expect(labelForKind('apartment', '')).toBe('apartment');
  });

  it('saves Other as the typed name', () => {
    expect(labelForKind('other', ' Gym ')).toBe('Gym');
  });

  it('saves no label when nothing is picked', () => {
    expect(labelForKind(null, 'Gym')).toBe('');
  });
});

describe('addressLabelText', () => {
  it('shows built-in kinds in the app language', () => {
    expect(addressLabelText('home')).toBe('Home');
    expect(addressLabelText('work')).toBe('Work');
    expect(addressLabelText('apartment')).toBe('Apartment');
  });

  it('shows a custom name as typed', () => {
    expect(addressLabelText('Gym')).toBe('Gym');
  });

  it('falls back to "Address" with no label', () => {
    expect(addressLabelText('')).toBe('Address');
  });
});

describe('labelIcon', () => {
  it('gives each kind its own icon', () => {
    expect(ADDRESS_KINDS.map(labelIcon)).toEqual(['home', 'briefcase', 'building', 'pin']);
    expect(labelIcon(null)).toBe('pin');
  });
});

describe('deliverToText', () => {
  const place = { addressLine1: '5 Merchants Street', city: 'Valletta' };

  it('shows the chosen address street', () => {
    expect(deliverToText(place, 'Malta')).toBe('5 Merchants Street');
  });

  it('falls back to the city when the street is blank', () => {
    expect(deliverToText({ addressLine1: ' ', city: 'Sliema' }, 'Malta')).toBe('Sliema');
  });

  it('uses the fallback with no address', () => {
    expect(deliverToText(undefined, 'Malta')).toBe('Malta');
  });
});
