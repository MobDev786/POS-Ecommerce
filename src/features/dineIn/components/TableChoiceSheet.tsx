import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, SheetModal } from '../../../components/ui';
import { spacing } from '../../../theme';

export type TableChoiceSheetProps = {
  visible: boolean;
  tableId: number;
  restaurantName: string;
  isCalling: boolean;
  isOnTheWay: boolean;
  secondsLeft: number;
  error: string | null;
  /** What the scan did to an existing basket, if anything. */
  notice?: string | null;
  onCallWaiter: () => void;
  onSelfCheckout: () => void;
  onClose: () => void;
};

/**
 * The question a table link asks on arrival: have a waiter take the order,
 * or order from the phone. After a waiter call it confirms help is coming and
 * holds the button for the cooldown.
 */
function TableChoiceSheetBase({
  visible,
  tableId,
  restaurantName,
  isCalling,
  isOnTheWay,
  secondsLeft,
  error,
  notice,
  onCallWaiter,
  onSelfCheckout,
  onClose,
}: TableChoiceSheetProps) {
  return (
    <SheetModal visible={visible} title={`Table ${tableId}`} onClose={onClose}>
      <View style={styles.body}>
        <AppText variant="body" color="textMuted">
          {isOnTheWay
            ? `A waiter is on the way to table ${tableId}.`
            : `Welcome to ${restaurantName}. How would you like to order?`}
        </AppText>

        {notice ? (
          <AppText variant="caption" color="textMuted">
            {notice}
          </AppText>
        ) : null}

        {error ? (
          <AppText variant="caption" color="danger">
            {error}
          </AppText>
        ) : null}

        <Button
          label={
            isOnTheWay ? `On the way · ${secondsLeft}s` : error ? 'Try again' : 'Call the waiter'
          }
          variant="outline"
          iconLeft="bell"
          loading={isCalling}
          disabled={isOnTheWay || isCalling}
          onPress={onCallWaiter}
        />
        <Button label="Self checkout" iconLeft="bag" onPress={onSelfCheckout} />
      </View>
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md, paddingTop: spacing.sm },
});

export const TableChoiceSheet = memo(TableChoiceSheetBase);
