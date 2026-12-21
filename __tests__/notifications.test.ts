import { announce } from '../src/services/notifications';

const message = { key: 'kitchen:hash#182:all:Ready', type: 'success' as const, title: 'Order is ready', message: 'Your order is ready.' };

describe('announce', () => {
  const deps = (appState: 'active' | 'background' | 'inactive') => ({
    appState: () => appState,
    toast: jest.fn(),
    notify: jest.fn(),
  });

  it('shows a toast while the app is in front', () => {
    const d = deps('active');
    announce(message, d);
    expect(d.toast).toHaveBeenCalledWith(message);
    expect(d.notify).not.toHaveBeenCalled();
  });

  it('notifies the phone while the app is in the background', () => {
    for (const state of ['background', 'inactive'] as const) {
      const d = deps(state);
      announce(message, d);
      expect(d.notify).toHaveBeenCalledWith(message);
      expect(d.toast).not.toHaveBeenCalled();
    }
  });
});
