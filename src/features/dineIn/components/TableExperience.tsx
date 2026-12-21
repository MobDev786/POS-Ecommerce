import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Modal } from 'react-native';

import { LocatingOverlay } from '../../../components/ui';

import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import type { MerchantDetail } from '../../../types';
import {
  selectActiveTable,
  selectVenueGateAsks,
  tableEnded,
  tableStarted,
  type TableArrival,
  type TableSession,
} from '../dineInSlice';
import { basketCleared, basketReplaced, selectBasket } from '../../basket/basketSlice';
import { planArrivalBasket } from '../arrivalBasket';
import { tableCoordinates } from '../proximity';
import { t } from '../../../i18n/setup';
import { useProximityCheck } from '../useProximityCheck';
import { useWaiterCall } from '../useWaiterCall';
import { arrivalSheet, callCoinState, waiterChip } from '../tableWelcome';
import { seatKey, shouldShowWelcome, welcomeShown } from '../welcomeSeen';
import { ProximityGate } from './ProximityGate';
import { TableBar } from './TableBar';
import { TableWelcomeSheet } from './TableWelcomeSheet';

export type TableExperienceProps = {
  detail: MerchantDetail;
  /** Set when a table link just landed on this restaurant. */
  arrival?: TableArrival;
};

/**
 * Everything the restaurant screen shows for a table: it starts the session
 * once the store's siteHash is known, then renders the table bar, the
 * table welcome and the location gate.
 */
export function TableExperience({ detail, arrival }: TableExperienceProps) {
  const dispatch = useAppDispatch();
  const table = useAppSelector(state => selectActiveTable(state));
  const basket = useAppSelector(selectBasket);
  const started = useRef(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!arrival || !detail.siteHash || started.current) {
      return;
    }
    started.current = true;

    // The basket already there: kept for this outlet, cleared for another.
    const menu = [...detail.popular, ...detail.sections.flatMap(section => section.products)];
    const plan = planArrivalBasket(basket, detail.merchant.id, menu);
    if (plan.kind === 'cleared') {
      dispatch(basketCleared());
      setNotice(t('app.dineIn.basketCleared', { store: plan.from }));
    } else if (plan.kind === 'reconciled') {
      dispatch(
        basketReplaced({
          merchantId: detail.merchant.id,
          merchantName: detail.merchant.name,
          merchantImageUrl: detail.merchant.imageUrl,
          siteHash: detail.siteHash,
          lines: plan.lines,
        }),
      );
      if (plan.removed.length > 0) {
        setNotice(
          t('app.dineIn.removedHere', { items: plan.removed.join(', ') }),
        );
      }
    }

    dispatch(
      tableStarted({
        ...arrival,
        coordinates: tableCoordinates(detail.coordinates, arrival.coordinates),
        siteHash: detail.siteHash,
        startedAt: Date.now(),
      }),
    );
  }, [arrival, detail, basket, dispatch]);

  if (!table || table.merchantId !== detail.merchant.id) {
    return null;
  }
  return <ActiveTable table={table} askOnArrival={Boolean(arrival)} notice={notice} />;
}

function ActiveTable({
  table,
  askOnArrival,
  notice,
}: {
  table: TableSession;
  askOnArrival: boolean;
  notice: string | null;
}) {
  const dispatch = useAppDispatch();
  const proximity = useProximityCheck(table.coordinates);
  const waiter = useWaiterCall(table);
  const seat = seatKey(table);

  // Once per entry through a table link; not again on moving around the app.
  const [choiceOpen, setChoiceOpen] = useState(() => askOnArrival && shouldShowWelcome(seat));
  const [gateOpen, setGateOpen] = useState(false);
  const [welcomeUp, setWelcomeUp] = useState(false);
  const [isLocating, setIsLocating] = useState(false);

  useEffect(() => {
    if (choiceOpen) {
      welcomeShown(seat);
    }
  }, [choiceOpen, seat]);

  // A failed check raises the gate (once per result), whatever opened it.
  const result = proximity.result;
  useEffect(() => {
    if (result && !result.ok) {
      setGateOpen(true);
    }
  }, [result]);

  // An add or the basket while not confirmed here asks for the gate again.
  const gateAsks = useAppSelector(selectVenueGateAsks);
  const seenAsks = useRef(gateAsks);
  useEffect(() => {
    if (gateAsks !== seenAsks.current) {
      seenAsks.current = gateAsks;
      setChoiceOpen(false);
      setGateOpen(true);
    }
  }, [gateAsks]);

  /** Re-checks the venue, then calls; a failed check raises the gate instead. */
  const callWaiter = useCallback(async () => {
    setIsLocating(true);
    let near = false;
    try {
      near = (await proximity.ensureFresh()).ok;
    } catch {
      near = false;
    }
    if (near) {
      // Same tick as the call's own loading state, so the coin never flickers idle.
      const sent = waiter.call();
      setIsLocating(false);
      // Called: the options step aside; the table bar keeps the time.
      if (await sent) {
        setChoiceOpen(false);
      }
    } else {
      setIsLocating(false);
      setGateOpen(true);
    }
  }, [proximity, waiter]);

  const callState = callCoinState({
    ready: Boolean(result?.ok),
    isLocating,
    isCalling: waiter.isCalling,
    isOnTheWay: waiter.isOnTheWay,
    hasLapsedCall: waiter.hasLapsedCall,
    error: waiter.error,
  });

  // The options only once the customer is confirmed at the restaurant.
  const sheet = arrivalSheet({ choiceOpen, gateOpen, result });
  const openChoices = useCallback(() => setChoiceOpen(true), []);
  const closeChoices = useCallback(() => setChoiceOpen(false), []);
  const leave = useCallback(() => dispatch(tableEnded()), [dispatch]);

  return (
    <>
      <TableBar
        tableId={table.tableId}
        waiter={{
          chip: waiterChip({
            isOnTheWay: waiter.isOnTheWay,
            hasLapsedCall: waiter.hasLapsedCall,
            isCalling: waiter.isCalling || isLocating,
          }),
          secondsLeft: waiter.secondsLeft,
          totalSeconds: waiter.totalSeconds,
          endsAt: waiter.endsAt,
        }}
        onOpenChoices={openChoices}
        onCallWaiter={callWaiter}
        onLeave={leave}
      />

      {/* Until the location check is back: no options yet, just the check. */}
      <Modal visible={sheet === 'checking'} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent>
        <LocatingOverlay label={t('venueCheck.checking')} />
      </Modal>

      {/* Only for a customer at the restaurant; steps aside for the gate. */}
      <TableWelcomeSheet
        visible={sheet === 'welcome'}
        tableId={table.tableId}
        restaurantName={table.restaurantName}
        callState={callState}
        isLocating={isLocating}
        secondsLeft={waiter.secondsLeft}
        totalSeconds={waiter.totalSeconds}
        error={waiter.error}
        notice={notice}
        onCallWaiter={callWaiter}
        onViewMenu={closeChoices}
        onClose={closeChoices}
        onPresenceChange={setWelcomeUp}
      />

      {/* Waits for the welcome's exit, so the two sheets never cross. */}
      <ProximityGate
        visible={sheet === 'gate' && !welcomeUp}
        result={result}
        restaurantName={table.restaurantName}
        isChecking={proximity.status === 'checking'}
        onRetry={async () => {
          const next = await proximity.retry();
          if (next.ok) {
            setGateOpen(false);
          }
        }}
        onOpenSettings={proximity.openSettings}
        onSwitchToDelivery={() => {
          setGateOpen(false);
          setChoiceOpen(false);
          // The basket stays; the menu now orders for delivery.
          dispatch(tableEnded());
        }}
        onClose={() => {
          setGateOpen(false);
          setChoiceOpen(false);
        }}
      />
    </>
  );
}
