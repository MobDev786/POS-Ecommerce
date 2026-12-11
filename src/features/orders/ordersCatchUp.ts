import type { AppStateStatus } from 'react-native';

/**
 * The hubs only report what happens while My orders is on screen. An order
 * placed elsewhere (the web, another phone) while the customer was away is
 * caught up from GetSalesLogs on the way back: on returning to the screen,
 * and on the app returning to the foreground. The first visit loads the list
 * itself, so it needs no reload.
 */
export function createCatchUp(refetch: () => unknown) {
  let visited = false;
  return {
    focused() {
      if (visited) {
        refetch();
      }
      visited = true;
    },
    appState(state: AppStateStatus) {
      if (state === 'active') {
        refetch();
      }
    },
  };
}
