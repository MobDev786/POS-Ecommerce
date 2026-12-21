import { useEffect, useState } from 'react';
import { navigationRef } from '../../navigation/navigationRef';

/** Before navigation is ready the app is opening on the Home tab. */
const routeNow = () => (navigationRef.isReady() ? navigationRef.getCurrentRoute()?.name : 'HomeTab');

/** The screen showing, followed from outside the screens. */
export function useCurrentRouteName(): string | undefined {
  const [route, setRoute] = useState(routeNow);

  useEffect(() => {
    setRoute(routeNow());
    return navigationRef.addListener('state', () => setRoute(routeNow()));
  }, []);

  return route;
}
