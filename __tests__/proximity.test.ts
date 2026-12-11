import {
  distanceMeters,
  evaluateProximity,
  fixMaxAgeMs,
  formatDistance,
  tableCoordinates,
} from '../src/features/dineIn/proximity';

const VALLETTA = { latitude: 35.8989, longitude: 14.5146 };
const SLIEMA = { latitude: 35.9122, longitude: 14.5042 };

/** A point `meters` due north of `from` (1° latitude ≈ 111 195 m). */
const north = (from: typeof VALLETTA, meters: number) => ({
  latitude: from.latitude + meters / 111195,
  longitude: from.longitude,
});

describe('distanceMeters', () => {
  it('measures Valletta to Sliema', () => {
    expect(distanceMeters(VALLETTA, SLIEMA)).toBeGreaterThan(1650);
    expect(distanceMeters(VALLETTA, SLIEMA)).toBeLessThan(1800);
  });

  it('is zero for the same point', () => {
    expect(distanceMeters(VALLETTA, VALLETTA)).toBe(0);
  });
});

describe('evaluateProximity', () => {
  it('lets a customer within 550 m through', () => {
    expect(evaluateProximity(VALLETTA, { coords: north(VALLETTA, 120), accuracy: 10 })).toEqual({
      ok: true,
      skipped: false,
    });
    expect(evaluateProximity(VALLETTA, { coords: north(VALLETTA, 540), accuracy: 10 })).toEqual({
      ok: true,
      skipped: false,
    });
  });

  it('refuses a customer beyond 550 m, saying how far', () => {
    const result = evaluateProximity(VALLETTA, { coords: north(VALLETTA, 560), accuracy: 10 });
    expect(result).toMatchObject({ ok: false, reason: 'too-far' });
    expect((result as { distanceMeters: number }).distanceMeters).toBeCloseTo(560, -1);
  });

  it("does not stretch the radius by the fix's inaccuracy", () => {
    expect(evaluateProximity(VALLETTA, { coords: north(VALLETTA, 700), accuracy: 300 })).toMatchObject({
      ok: false,
      reason: 'too-far',
    });
  });

  it('lets in a customer about 500 m from an outlet in Karachi (a real test)', () => {
    const outlet = { latitude: 24.8595, longitude: 67.0665 };
    expect(evaluateProximity(outlet, { coords: { latitude: 24.864, longitude: 67.067 }, accuracy: 15 })).toEqual({
      ok: true,
      skipped: false,
    });
  });

  it('asks for precise location when a rough fix lands beyond the radius', () => {
    expect(evaluateProximity(VALLETTA, { coords: north(VALLETTA, 1500), accuracy: 2000 })).toEqual({
      ok: false,
      reason: 'imprecise',
    });
  });

  it('lets a rough fix through when it still lands within the radius', () => {
    expect(evaluateProximity(VALLETTA, { coords: north(VALLETTA, 300), accuracy: 2000 })).toEqual({
      ok: true,
      skipped: false,
    });
  });

  it('refuses a store without coordinates, without asking for a GPS fix', () => {
    expect(evaluateProximity(null, null)).toEqual({ ok: false, reason: 'no-venue-location' });
    expect(evaluateProximity(null, { coords: VALLETTA, accuracy: 5 })).toEqual({
      ok: false,
      reason: 'no-venue-location',
    });
  });

  it('reports a blocked permission', () => {
    expect(evaluateProximity(VALLETTA, null, 'blocked')).toEqual({ ok: false, reason: 'blocked' });
  });

  it('treats a missing fix as unavailable', () => {
    expect(evaluateProximity(VALLETTA, null)).toEqual({ ok: false, reason: 'unavailable' });
  });
});

describe('tableCoordinates', () => {
  it("checks against the store's own position (storeInfo) first", () => {
    expect(tableCoordinates(VALLETTA, SLIEMA)).toEqual(VALLETTA);
  });

  it("falls back to the outlet list's position", () => {
    expect(tableCoordinates(null, SLIEMA)).toEqual(SLIEMA);
    expect(tableCoordinates(undefined, SLIEMA)).toEqual(SLIEMA);
  });

  it('has none when neither source has one', () => {
    expect(tableCoordinates(undefined, null)).toBeNull();
  });
});

describe('fixMaxAgeMs', () => {
  it('lets the first check use a recent position', () => {
    expect(fixMaxAgeMs('first')).toBe(5 * 60 * 1000);
  });

  it('makes Try again ask for a new position', () => {
    expect(fixMaxAgeMs('retry')).toBe(0);
  });
});

describe('formatDistance', () => {
  it('rounds metres to the nearest 10 below a kilometre', () => {
    expect(formatDistance(84)).toBe('80 m');
    expect(formatDistance(996)).toBe('1.0 km');
    expect(formatDistance(3)).toBe('10 m');
  });

  it('shows kilometres with one decimal', () => {
    expect(formatDistance(1234)).toBe('1.2 km');
    expect(formatDistance(15800)).toBe('15.8 km');
  });
});
