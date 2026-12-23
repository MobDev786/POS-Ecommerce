import type { CatalogOutlets } from '../../../features/merchants/catalogFilter';
import { field } from './common';

/**
 * Storefront/SearchProducts and Storefront/GetOutletsByTag answer alike: whether
 * the server's product catalog can be trusted (`available`), and the outlets
 * with matching products. Field names are read in any case; only
 * storeRequestID and storeOutletID are kept, as the web keeps them.
 */
export function mapCatalogOutlets(data: unknown): CatalogOutlets {
  const listed = field(data, 'outlets');
  const outlets = (Array.isArray(listed) ? listed : []).flatMap(entry => {
    const storeRequestID = Number(field(entry, 'storeRequestID')) || 0;
    const storeOutletID = Number(field(entry, 'storeOutletID')) || 0;
    return storeRequestID > 0 ? [{ storeRequestID, storeOutletID }] : [];
  });
  return { available: field(data, 'available') === true, outlets };
}
