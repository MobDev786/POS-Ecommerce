import React, { useCallback, useEffect, useRef, useState } from 'react';

import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import type { MerchantDetail } from '../../../types';
import {
  selectActiveTable,
  tableEnded,
  tableStarted,
  type TableArrival,
  type TableSession,
} from '../dineInSlice';
import { basketCleared, basketReplaced, selectBasket } from '../../basket/basketSlice';
import { planArrivalBasket } from '../arrivalBasket';
import { tableCoordinates } from '../proximity';
import { useProximityCheck } from '../useProximityCheck';
import { useWaiterCall } from '../useWaiterCall';
import { ProximityGate } from './ProximityGate';
import { TableBar } from './TableBar';
import { TableChoiceSheet } from './TableChoiceSheet';

export type TableExperienceProps = {
  detail: MerchantDetail;
  /** Set when a table link just landed on this restaurant. */
  arrival?: TableArrival;
};

/**
 * Everything the restaurant screen shows for a table: it starts the session
 * once the store's siteHash is known, then renders the table bar, the
 * waiter / self-checkout choice and the location gate.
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
      setNotice(`Your basket from ${plan.from} was cleared.`);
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
          `Removed from your basket, not available here: ${plan.removed.join(', ')}.`,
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

  const [choiceOpen, setChoiceOpen] = useState(askOnArrival);
  const [gateOpen, setGateOpen] = useState(false);

  // A failed check raises the gate (once per result), whatever opened it.
  const result = proximity.result;
  useEffect(() => {
    if (result && !result.ok) {
      setGateOpen(true);
    }
  }, [result]);

  const isNear = Boolean(result?.ok);

  /** Runs `action` only once the customer is confirmed at the venue. */
  const whenNear = useCallback(
    async (action: () => void) => {
      const fresh = await proximity.ensureFresh();
      if (fresh.ok) {
        action();
      } else {
        setGateOpen(true);
      }
    },
    [proximity],
  );

  const callWaiter = useCallback(() => {
    whenNear(() => {
      waiter.call();
    });
  }, [whenNear, waiter]);

  const openChoices = useCallback(() => setChoiceOpen(true), []);
  const closeChoices = useCallback(() => setChoiceOpen(false), []);
  const leave = useCallback(() => dispatch(tableEnded()), [dispatch]);

  return (
    <>
      <TableBar
        tableId={table.tableId}
        waiterLabel={waiter.isOnTheWay ? `On the way · ${waiter.secondsLeft}s` : 'Call waiter'}
        waiterDisabled={waiter.isOnTheWay || waiter.isCalling}
        onOpenChoices={openChoices}
        onCallWaiter={callWaiter}
        onLeave={leave}
      />

      <TableChoiceSheet
        visible={choiceOpen && isNear && !gateOpen}
        tableId={table.tableId}
        restaurantName={table.restaurantName}
        isCalling={waiter.isCalling}
        isOnTheWay={waiter.isOnTheWay}
        secondsLeft={waiter.secondsLeft}
        error={waiter.error}
        notice={notice}
        onCallWaiter={callWaiter}
        onSelfCheckout={closeChoices}
        onClose={closeChoices}
      />

      <ProximityGate
        visible={gateOpen && Boolean(result && !result.ok)}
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
        onClose={() => setGateOpen(false)}
      />
    </>
  );
}
