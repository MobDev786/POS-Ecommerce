import { Platform } from 'react-native';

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

/**
 * Every mounted <DialogHost />, oldest first. On iOS a Modal is presented by
 * the view controller it sits in, and one already presenting a native modal
 * screen (AddressForm, Product…) cannot present another: the dialog would
 * never show and every dialog after it would wait behind it. So each native
 * modal screen mounts its own host and only the newest one, the one on top,
 * draws.
 */
let hosts: number[] = [];
let nextHostId = 1;

/** A button's action, waiting for the dialog to finish closing (iOS). */
let afterClose: (() => void) | undefined;
let afterCloseTimer: ReturnType<typeof setTimeout> | undefined;
/** In case the Modal never reports it closed (its host went away). */
const AFTER_CLOSE_FALLBACK_MS = 600;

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

export const newDialogHostId = (): number => nextHostId++;

/** The dialog this host should draw: the current one, if it is the top host. */
export const dialogForHost = (hostId: number): Dialog | null =>
  hosts[hosts.length - 1] === hostId ? currentDialog() : null;

export function registerDialogHost(hostId: number): () => void {
  hosts = [...hosts, hostId];
  notify();
  return () => {
    hosts = hosts.filter(id => id !== hostId);
    notify();
  };
}

export function subscribeDialogs(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Closes the dialog first, so a button that opens another dialog queues
 * behind nothing. On iOS, when no dialog follows, the action waits until the
 * Modal has finished closing (dialogDismissed): an action that closes its
 * screen (Delete on the address form) would otherwise dismiss the screen
 * while the dialog is still dismissing, which UIKit ignores, leaving the app
 * stuck.
 */
function close(run?: () => void) {
  queue = queue.slice(1);
  if (run && Platform.OS === 'ios' && queue.length === 0) {
    dialogDismissed();
    afterClose = run;
    afterCloseTimer = setTimeout(dialogDismissed, AFTER_CLOSE_FALLBACK_MS);
    notify();
    return;
  }
  notify();
  run?.();
}

/** The host's Modal finished closing: runs the pressed button's action. */
export function dialogDismissed(): void {
  clearTimeout(afterCloseTimer);
  afterCloseTimer = undefined;
  const run = afterClose;
  afterClose = undefined;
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
  hosts = [];
  listeners.clear();
  clearTimeout(afterCloseTimer);
  afterCloseTimer = undefined;
  afterClose = undefined;
}
