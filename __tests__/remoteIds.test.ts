import { randomUuidV4, stripIdSuffix, suffixId } from '../src/services/remote/mappers/common';
import { isAuthExpiry } from '../src/services/api/baseQuery';

const FIXED_UUID = () => '1234abcd-ab12-4c3d-8e9f-0123456789ab';

describe('stripIdSuffix', () => {
  it("keeps only the id before the backend's random suffix", () => {
    expect(stripIdSuffix('35&&_f7d2-c6c5-406c-9bb7-d2a6a89975f8')).toBe('35');
  });

  it('leaves a bare id as it is', () => {
    expect(stripIdSuffix(35)).toBe('35');
  });
});

describe('suffixId', () => {
  it('appends the uuid without its first 9 characters', () => {
    expect(suffixId(39, FIXED_UUID)).toBe('39&&_ab12-4c3d-8e9f-0123456789ab');
  });

  it('leaves an already suffixed id unchanged', () => {
    expect(suffixId('39&&_x', FIXED_UUID)).toBe('39&&_x');
  });

  it('uses a fresh suffix on every call', () => {
    expect(suffixId(39)).not.toBe(suffixId(39));
  });
});

describe('randomUuidV4', () => {
  it('produces a version 4 uuid', () => {
    expect(randomUuidV4()).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });
});

describe('isAuthExpiry', () => {
  it('is a 401 while signed in', () => {
    expect(isAuthExpiry(401, 'tok')).toBe(true);
  });

  it('is not a 401 for a guest', () => {
    expect(isAuthExpiry(401, null)).toBe(false);
  });

  it('is not any other failure', () => {
    expect(isAuthExpiry(500, 'tok')).toBe(false);
  });
});
