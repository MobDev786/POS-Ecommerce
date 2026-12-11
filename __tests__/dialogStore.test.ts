import {
  currentDialog,
  dialogDismissed,
  dialogForHost,
  dismissDialog,
  newDialogHostId,
  registerDialogHost,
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
    expect(currentDialog()).toBeNull();
    dialogDismissed();
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('on iOS, runs the action only once the dialog has finished closing', () => {
    const onPress = jest.fn();
    showDialog('Delete?', undefined, [{ text: 'Delete', onPress }]);
    pressDialogButton(0);
    expect(onPress).not.toHaveBeenCalled();
    dialogDismissed();
    dialogDismissed();
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('still runs the action if the dialog never reports it closed', () => {
    jest.useFakeTimers();
    const onPress = jest.fn();
    showDialog('Delete?', undefined, [{ text: 'Delete', onPress }]);
    pressDialogButton(0);
    jest.advanceTimersByTime(600);
    expect(onPress).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });

  it('runs the action at once when another dialog follows', () => {
    const onPress = jest.fn();
    showDialog('First', undefined, [{ text: 'Go', onPress }]);
    showDialog('Second');
    pressDialogButton(0);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('is drawn only by the newest host, the one on top', () => {
    const root = newDialogHostId();
    const modalScreen = newDialogHostId();
    const unregisterRoot = registerDialogHost(root);
    showDialog('Hello');
    expect(dialogForHost(root)?.title).toBe('Hello');
    const unregisterModal = registerDialogHost(modalScreen);
    expect(dialogForHost(root)).toBeNull();
    expect(dialogForHost(modalScreen)?.title).toBe('Hello');
    unregisterModal();
    expect(dialogForHost(root)?.title).toBe('Hello');
    unregisterRoot();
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
    dialogDismissed();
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
    dialogDismissed();
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
