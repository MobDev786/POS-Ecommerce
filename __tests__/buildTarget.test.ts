import { readTarget } from '../src/config/target';

const staging = {
  APP_ENV: 'staging',
  API_BASE_URL: 'https://orderapi.dakarpos.com/api',
  API_V1_BASE_URL: 'https://orderapi.dakarpos.com/api/v1',
  ORDERS_HUB_URL: 'https://orderapi.dakarpos.com/hubs/orders',
  TRACKING_HUB_URL: 'https://api.dakarpos.com/hubs/orders',
  LINK_HOST: 'order.dakarpos.com',
};

describe('readTarget', () => {
  it('reads a complete env file', () => {
    expect(readTarget(staging)).toEqual({
      name: 'staging',
      api: {
        baseUrl: 'https://orderapi.dakarpos.com/api',
        v1BaseUrl: 'https://orderapi.dakarpos.com/api/v1',
        ordersHubUrl: 'https://orderapi.dakarpos.com/hubs/orders',
        trackingHubUrl: 'https://api.dakarpos.com/hubs/orders',
      },
      linkHost: 'order.dakarpos.com',
    });
  });

  it('accepts the Android flavor when it matches the env file', () => {
    expect(readTarget({ ...staging, FLAVOR: 'staging' }).name).toBe('staging');
  });

  it('refuses a build whose flavor and env file disagree', () => {
    expect(() => readTarget({ ...staging, FLAVOR: 'production' })).toThrow(
      /production build was given the staging env file/,
    );
  });

  it('refuses a missing value, naming it', () => {
    const partial: Record<string, string> = { ...staging };
    delete partial.TRACKING_HUB_URL;
    expect(() => readTarget(partial)).toThrow(/TRACKING_HUB_URL/);
  });

  it('refuses an unknown environment', () => {
    expect(() => readTarget({ ...staging, APP_ENV: 'qa' })).toThrow(/APP_ENV/);
  });

  it('refuses a URL that is not https', () => {
    expect(() => readTarget({ ...staging, API_BASE_URL: 'http://orderapi.dakarpos.com/api' })).toThrow(
      /API_BASE_URL/,
    );
  });

  it('lower-cases the link host, as links are compared lower-cased', () => {
    expect(readTarget({ ...staging, LINK_HOST: 'Order.DakarPOS.com' }).linkHost).toBe('order.dakarpos.com');
  });
});
