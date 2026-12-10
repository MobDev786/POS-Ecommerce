import { showDialog } from '../../components/ui/dialog/dialogStore';
import { t } from '../../i18n/setup';
import { addressSummary, type DeliveryAddress } from './addressRules';

/**
 * Asks before an address is deleted, naming it, and deletes only on Delete.
 * Cancel, Back or a tap outside keeps it.
 */
export function confirmDeleteAddress(
  address: Pick<DeliveryAddress, 'addressLine1' | 'addressLine2' | 'city'>,
  onDelete: () => void,
): void {
  const summary = addressSummary(address);
  const note = t('app.addresses.deleteNote');
  showDialog(t('app.addresses.deleteTitle'), summary ? `${summary}\n\n${note}` : note, [
    { text: t('app.addresses.deleteCancel'), style: 'cancel' },
    { text: t('app.addresses.deleteConfirm'), style: 'destructive', onPress: onDelete },
  ]);
}
