import { t } from '../../../i18n/setup';

/** The same shape as React Native's Alert buttons, so call sites read the same. */
export type DialogButton = {
  text: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
};

export type Dialog = { id: number; title: string; message?: string; buttons: DialogButton[] };

type Listener = () => void;

let queue: Dialog[] = [];
let nextId = 1;
const listeners = new Set<Listener>();

const notify = () => listeners.forEach(listener => listener());

/**
 * The app's own alert: `showDialog(title, message, buttons)` takes what
 * `Alert.alert` takes and is drawn by <DialogHost />. Dialogs queue, one at
 * a time.
 */
export function showDialog(title: string, message?: string, buttons?: DialogButton[]): void {
  queue = [
    ...queue,
    { id: nextId++, title, message, buttons: buttons?.length ? buttons : [{ text: t('session.ok') }] },
  ];
  if (queue.length === 1) {
    notify();
  }
}

export const currentDialog = (): Dialog | null => queue[0] ?? null;

export function subscribeDialogs(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Closes the dialog first, so a button that opens another dialog queues behind nothing. */
function close(run?: () => void) {
  queue = queue.slice(1);
  notify();
  run?.();
}

export function pressDialogButton(index: number): void {
  const dialog = currentDialog();
  if (dialog) {
    close(dialog.buttons[index]?.onPress);
  }
}

/** Back, or a tap outside: the cancel button's action, if there is one. */
export function dismissDialog(): void {
  const dialog = currentDialog();
  if (dialog) {
    close(dialog.buttons.find(button => button.style === 'cancel')?.onPress);
  }
}

/** For tests. */
export function resetDialogs(): void {
  queue = [];
  listeners.clear();
}
