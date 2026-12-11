import { confirmDeleteAddress } from '../src/features/addresses/confirmDeleteAddress';
import {
  currentDialog,
  dialogDismissed,
  dismissDialog,
  pressDialogButton,
  resetDialogs,
} from '../src/components/ui/dialog/dialogStore';

const address = { addressLine1: '12 Triq il-Kbira', addressLine2: '', city: 'Sliema' };

describe('confirmDeleteAddress', () => {
  afterEach(resetDialogs);

  it('asks first, naming the address, before anything is deleted', () => {
    const onDelete = jest.fn();
    confirmDeleteAddress(address, onDelete);

    const dialog = currentDialog();
    expect(dialog?.title).toBe('Delete this address?');
    expect(dialog?.message).toBe('12 Triq il-Kbira, Sliema\n\nIt will be removed from your saved addresses.');
    expect(dialog?.buttons.map(button => [button.text, button.style])).toEqual([
      ['Cancel', 'cancel'],
      ['Delete', 'destructive'],
    ]);
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('deletes on Delete, once the dialog has closed', () => {
    const onDelete = jest.fn();
    confirmDeleteAddress(address, onDelete);
    pressDialogButton(1);
    expect(onDelete).not.toHaveBeenCalled();
    dialogDismissed();
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('keeps the address on Cancel, or when the dialog is dismissed', () => {
    const onDelete = jest.fn();
    confirmDeleteAddress(address, onDelete);
    pressDialogButton(0);
    confirmDeleteAddress(address, onDelete);
    dismissDialog();
    dialogDismissed();
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('gives only the note when the address has no lines', () => {
    confirmDeleteAddress({ addressLine1: ' ', addressLine2: '', city: '' }, jest.fn());
    expect(currentDialog()?.message).toBe('It will be removed from your saved addresses.');
  });
});
