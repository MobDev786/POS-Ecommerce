import {
  currentDialog,
  dismissDialog,
  pressDialogButton,
  resetDialogs,
  showDialog,
  subscribeDialogs,
} from '../src/components/ui/dialog/dialogStore';

beforeEach(resetDialogs);

describe('dialogStore', () => {
  it('shows a dialog with an OK button when none are given', () => {
    showDialog('Location saved', 'Type the street in.');
    expect(currentDialog()).toMatchObject({
      title: 'Location saved',
      message: 'Type the street in.',
      buttons: [{ text: 'OK' }],
    });
  });

  it('runs the pressed button and closes the dialog', () => {
    const onPress = jest.fn();
    showDialog('Start a new basket?', undefined, [{ text: 'Keep', style: 'cancel' }, { text: 'Start', onPress }]);
    pressDialogButton(1);
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(currentDialog()).toBeNull();
  });

  it('shows dialogs one at a time, in order', () => {
    showDialog('First');
    showDialog('Second');
    expect(currentDialog()?.title).toBe('First');
    pressDialogButton(0);
    expect(currentDialog()?.title).toBe('Second');
  });

  it('treats back or a tap outside as the cancel button', () => {
    const onCancel = jest.fn();
    const onStart = jest.fn();
    showDialog('Switch?', undefined, [
      { text: 'Keep', style: 'cancel', onPress: onCancel },
      { text: 'Start', onPress: onStart },
    ]);
    dismissDialog();
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onStart).not.toHaveBeenCalled();
    expect(currentDialog()).toBeNull();
  });

  it('closes without running anything when there is no cancel button', () => {
    const onPress = jest.fn();
    showDialog('Saved', undefined, [{ text: 'OK', onPress }]);
    dismissDialog();
    expect(onPress).not.toHaveBeenCalled();
    expect(currentDialog()).toBeNull();
  });

  it('tells listeners when the dialog changes', () => {
    const listener = jest.fn();
    const unsubscribe = subscribeDialogs(listener);
    showDialog('Hello');
    pressDialogButton(0);
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    showDialog('Again');
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('ignores a second press on a dialog that is already closed', () => {
    const onPress = jest.fn();
    showDialog('Once', undefined, [{ text: 'Go', onPress }]);
    pressDialogButton(0);
    pressDialogButton(0);
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
