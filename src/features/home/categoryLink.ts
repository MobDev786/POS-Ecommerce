import { env } from '../../config/env';

/**
 * The category a storefront link names: https://<linkHost>/category/<part>,
 * where part is the business type's slug ("kids-baby") or its numeric id,
 * as on the web. Undefined for any other link.
 */
export function parseCategoryLink(url: string): string | undefined {
  const match = /^https?:\/\/([^/?#]+)(\/[^?#]*)?/i.exec(url.trim());
  if (!match || match[1].toLowerCase() !== env.dineIn.linkHost) {
    return undefined;
  }
  const parts = (match[2] ?? '').split('/').filter(Boolean);
  return parts.length === 2 && parts[0].toLowerCase() === 'category' ? parts[1] : undefined;
}
