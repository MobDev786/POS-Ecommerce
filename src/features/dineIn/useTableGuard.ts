import { useCallback } from 'react';

import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { selectAwayFromTable, venueGateAsked } from './dineInSlice';

/**
 * For a restaurant whose table the customer holds: while they are not
 * confirmed at it, `allow()` refuses and raises the location check (with Try
 * again and Switch to delivery) instead. Anywhere else it always allows.
 */
export function useTableGuard(merchantId: string | null | undefined) {
  const dispatch = useAppDispatch();
  const away = useAppSelector(state => selectAwayFromTable(state, merchantId));
  const allow = useCallback((): boolean => {
    if (away) {
      dispatch(venueGateAsked());
      return false;
    }
    return true;
  }, [away, dispatch]);
  return { away, allow };
}
