/**
 * Which backend a build talks to: staging (dakarpos.com) or production
 * (buzztill.com). The values come from .env.staging / .env.production,
 * chosen per Android flavor and iOS scheme by react-native-config.
 */

export const APP_ENVS = ['staging', 'production'] as const;
export type AppEnv = (typeof APP_ENVS)[number];

export type BuildTarget = {
  name: AppEnv;
  api: {
    /** The legacy (non-versioned) endpoints. */
    baseUrl: string;
    /** The v1 endpoints: most of the storefront. */
    v1BaseUrl: string;
    /** Where a placed order's own status comes from. */
    ordersHubUrl: string;
    /** Rider tracking. */
    trackingHubUrl: string;
  };
  /** The storefront host printed in table QR codes. */
  linkHost: string;
};

const URL_KEYS = ['API_BASE_URL', 'API_V1_BASE_URL', 'ORDERS_HUB_URL', 'TRACKING_HUB_URL'] as const;

function required(config: Record<string, unknown>, key: string): string {
  const value = config[key];
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`Build config: ${key} is missing from the env file.`);
  }
  return value.trim();
}

/**
 * Reads and checks the env file's values. Throws at startup rather than
 * letting a build talk to the wrong backend: a missing or non-https value,
 * or (Android) a flavor built with the other flavor's env file.
 */
export function readTarget(config: Record<string, unknown>): BuildTarget {
  const name = required(config, 'APP_ENV');
  if (!(APP_ENVS as readonly string[]).includes(name)) {
    throw new Error(`Build config: APP_ENV must be one of ${APP_ENVS.join(', ')}, not "${name}".`);
  }

  const flavor = config.FLAVOR;
  if (typeof flavor === 'string' && flavor && flavor !== name) {
    throw new Error(
      `Build config: this ${flavor} build was given the ${name} env file. ` +
        'Build one flavor per command (e.g. assembleProductionRelease), not assembleRelease.',
    );
  }

  const [baseUrl, v1BaseUrl, ordersHubUrl, trackingHubUrl] = URL_KEYS.map(key => {
    const url = required(config, key);
    if (!url.startsWith('https://')) {
      throw new Error(`Build config: ${key} must be an https:// URL.`);
    }
    return url;
  });

  return {
    name: name as AppEnv,
    api: { baseUrl, v1BaseUrl, ordersHubUrl, trackingHubUrl },
    linkHost: required(config, 'LINK_HOST').toLowerCase(),
  };
}
