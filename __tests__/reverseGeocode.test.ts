import { hasStreet, mapNominatim } from '../src/features/addresses/reverseGeocode';

describe('mapNominatim', () => {
  it('maps a full address the way the web does', () => {
    expect(
      mapNominatim({
        address: {
          house_number: '12',
          road: 'Triq il-Kbira',
          suburb: 'Ta’ Xbiex',
          state: 'Central Region',
          city: 'Sliema',
          postcode: 'SLM 1234',
        },
      }),
    ).toEqual({
      addressLine1: '12 Triq il-Kbira',
      addressLine2: 'Ta’ Xbiex, Central Region',
      city: 'Sliema',
      postalCode: 'SLM 1234',
    });
  });

  it('uses the road alone, the neighbourhood, and a village for the city', () => {
    expect(
      mapNominatim({ address: { road: 'Main Street', neighbourhood: 'Old Town', village: 'Mdina' } }),
    ).toEqual({ addressLine1: 'Main Street', addressLine2: 'Old Town', city: 'Mdina', postalCode: '' });
  });

  it('gives empty fields for an empty answer', () => {
    expect(mapNominatim({})).toEqual({ addressLine1: '', addressLine2: '', city: '', postalCode: '' });
  });
});

describe('mapNominatim fallbacks (as the web)', () => {
  it('takes a pedestrian, residential or footway name when there is no road', () => {
    expect(mapNominatim({ address: { house_number: '3', pedestrian: 'Pjazza San Ġorġ' } }).addressLine1).toBe(
      '3 Pjazza San Ġorġ',
    );
    expect(mapNominatim({ address: { residential: 'Fort Chambray' } }).addressLine1).toBe('Fort Chambray');
    expect(mapNominatim({ address: { footway: 'Upper Barrakka path' } }).addressLine1).toBe('Upper Barrakka path');
  });

  it('falls back to the building when there is no street', () => {
    expect(mapNominatim({ address: { building: 'Portomaso Tower' } }).addressLine1).toBe('Portomaso Tower');
  });

  it('prefers the neighbourhood, then suburb, quarter, city district and hamlet, for the area', () => {
    expect(mapNominatim({ address: { neighbourhood: 'Balluta', suburb: 'Sliema' } }).addressLine2).toBe('Balluta');
    expect(mapNominatim({ address: { quarter: 'Il-Fortini', state: 'Northern Harbour' } }).addressLine2).toBe(
      'Il-Fortini, Northern Harbour',
    );
    expect(mapNominatim({ address: { city_district: 'Gżira' } }).addressLine2).toBe('Gżira');
    expect(mapNominatim({ address: { hamlet: 'Baħar iċ-Ċagħaq' } }).addressLine2).toBe('Baħar iċ-Ċagħaq');
  });

  it('finds the city in a municipality, county or state district when there is no city, town or village', () => {
    expect(mapNominatim({ address: { municipality: 'Ħal Qormi' } }).city).toBe('Ħal Qormi');
    expect(mapNominatim({ address: { county: 'Gozo' } }).city).toBe('Gozo');
    expect(mapNominatim({ address: { state_district: 'South Eastern' } }).city).toBe('South Eastern');
  });
});

describe('hasStreet (whether to ask for the street)', () => {
  it('is true for a road, a building or a named place', () => {
    expect(hasStreet({ address: { road: 'Main Street' } })).toBe(true);
    expect(hasStreet({ address: { house_number: '4' } })).toBe(true);
    expect(hasStreet({ address: { building: 'Portomaso Tower' } })).toBe(true);
    expect(hasStreet({ name: 'Valletta Waterfront', address: {} })).toBe(true);
  });

  it('is false when only the area and city are known', () => {
    expect(hasStreet({ address: { suburb: 'Sliema', city: 'Sliema' } })).toBe(false);
    expect(hasStreet({})).toBe(false);
  });
});
