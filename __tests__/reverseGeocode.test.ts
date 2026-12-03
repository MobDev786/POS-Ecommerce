import { mapNominatim } from '../src/features/addresses/reverseGeocode';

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
