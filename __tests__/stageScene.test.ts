import { hasScene } from '../src/features/orders/orderTracking';

describe('hasScene', () => {
  it('draws a scene for the kitchen and packed stages', () => {
    expect(hasScene('preparing')).toBe(true);
    expect(hasScene('ready')).toBe(true);
  });

  it('keeps the icon for the rider and done stages', () => {
    expect(hasScene('handedOver')).toBe(false);
    expect(hasScene('delivered')).toBe(false);
  });
});
