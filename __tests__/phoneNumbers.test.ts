import {
  countryName,
  DEFAULT_COUNTRY,
  flagEmoji,
  isValidPhone,
  joinPhone,
  PHONE_COUNTRIES,
  phoneProblem,
  splitPhone,
} from '../src/utils/phone';

describe('phone countries', () => {
  it('starts on Malta and offers the web sign-up list, in its order', () => {
    expect(DEFAULT_COUNTRY).toEqual({ iso: 'MT', code: '356' });
    expect(PHONE_COUNTRIES.map(country => country.iso)).toEqual([
      'MT',
      'IT',
      'GB',
      'IE',
      'DE',
      'FR',
      'ES',
      'TR',
      'PK',
      'IN',
      'AE',
      'US',
    ]);
  });

  it('draws a flag from the ISO code', () => {
    expect(flagEmoji('MT')).toBe('🇲🇹');
    expect(flagEmoji('pk')).toBe('🇵🇰');
  });
});

describe('joinPhone (as the web builds PhoneNumber)', () => {
  it('puts the dialling code before the digits', () => {
    expect(joinPhone('356', '7912 3456')).toBe('+35679123456');
  });

  it('drops leading zeros typed out of habit', () => {
    expect(joinPhone('44', '07700 900123')).toBe('+447700900123');
  });

  it('keeps a number typed with its own + code', () => {
    expect(joinPhone('356', '+92 300 1234567')).toBe('+923001234567');
  });

  it('is empty when no digits were typed', () => {
    expect(joinPhone('356', ' ')).toBe('');
  });
});

describe('isValidPhone (6 to 15 digits, as the web checks)', () => {
  it('accepts a full number', () => {
    expect(isValidPhone('+35679123456')).toBe(true);
  });

  it('refuses too few or too many digits, or letters', () => {
    expect(isValidPhone('+3567')).toBe(false);
    expect(isValidPhone('+1234567890123456')).toBe(false);
    expect(isValidPhone('+356 79x12345')).toBe(false);
    expect(isValidPhone('')).toBe(false);
  });
});

describe('splitPhone (to show a saved number in the field)', () => {
  it('finds the country and the rest', () => {
    expect(splitPhone('+35679123456')).toEqual({ country: { iso: 'MT', code: '356' }, local: '79123456' });
    expect(splitPhone('+923001234567')).toEqual({ country: { iso: 'PK', code: '92' }, local: '3001234567' });
  });

  it('prefers the longer code where two could match', () => {
    expect(splitPhone('+353861234567').country.iso).toBe('IE');
    expect(splitPhone('+971501234567').country.iso).toBe('AE');
  });

  it('reads a number with spaces, as older addresses were saved', () => {
    expect(splitPhone('+356 7912 3456')).toEqual({ country: { iso: 'MT', code: '356' }, local: '79123456' });
  });

  it('starts on Malta for an empty or unknown number', () => {
    expect(splitPhone('')).toEqual({ country: { iso: 'MT', code: '356' }, local: '' });
    expect(splitPhone('+8613912345678')).toEqual({
      country: { iso: 'MT', code: '356' },
      local: '+8613912345678',
    });
  });

  it('treats a number without + as local digits', () => {
    expect(splitPhone('79123456')).toEqual({ country: { iso: 'MT', code: '356' }, local: '79123456' });
  });
});

describe('countryName (the picker rows)', () => {
  it('names every listed country in English when the phone has no names to offer', () => {
    PHONE_COUNTRIES.forEach(country => {
      expect(countryName(country.iso, 'en', null)).toMatch(/^[A-Z]/);
    });
    expect(countryName('MT', 'en', null)).toBe('Malta');
    expect(countryName('GB', 'en', null)).toBe('United Kingdom');
  });

  it("uses the phone's own names in the app language when it has them", () => {
    const names = (language: string) => ({ of: (iso: string) => `${language}:${iso}` });
    expect(countryName('MT', 'it', names)).toBe('it:MT');
  });

  it('falls back to English when the phone cannot name the country', () => {
    const broken = () => ({
      of: () => {
        throw new Error('no data');
      },
    });
    expect(countryName('MT', 'it', broken)).toBe('Malta');
  });
});

describe('phoneProblem (the sign-up check on the digits after the code)', () => {
  it('asks for a number when none is typed', () => {
    expect(phoneProblem('356', '')).toBe('required');
    expect(phoneProblem('356', '   ')).toBe('required');
  });

  it('rejects too few digits or letters', () => {
    expect(phoneProblem('356', '12')).toBe('invalid');
    expect(phoneProblem('356', '7912abcd')).toBe('invalid');
  });

  it('accepts a Maltese mobile typed with spaces', () => {
    expect(phoneProblem('356', '7912 3456')).toBeNull();
  });
});
