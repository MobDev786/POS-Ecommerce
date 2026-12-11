/**
 * In-app toasts. Anything can show one (the order runner, Place order); the
 * ToastHost mounted at the root draws them. A key is shown once, so the same
 * event reaching the app twice never shows twice.
 */
export type ToastMessage = { key: string; type: 'info' | 'success' | 'error'; title: string; message: string };

type Listener = (toast: ToastMessage) => void;

const listeners = new Set<Listener>();
const shown = new Set<string>();

export const toastBus = {
  show(toast: ToastMessage) {
    if (shown.has(toast.key)) {
      return;
    }
    shown.add(toast.key);
    listeners.forEach(listener => listener(toast));
  },
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
