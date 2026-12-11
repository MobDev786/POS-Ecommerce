import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '../../../components/ui';
import { spacing } from '../../../theme';
import type { BasketPromotions } from '../useBasketPromotions';
import { t } from '../../../i18n/setup';

/**
 * Above Place order while the basket's promotions aren't in: loading, or
 * failed with a retry. Nothing once they are. As on the web, the order waits.
 */
export function PromotionsNotice({ promotions }: { promotions: BasketPromotions }) {
  if (promotions.status === 'loading') {
    return (
      <AppText variant="caption" color="textMuted" align="center">
        {t('checkout.loadingPromos')}
      </AppText>
    );
  }
  if (promotions.status === 'error') {
    return (
      <View style={styles.row}>
        <AppText variant="caption" color="danger">
          {t('app.stores.promotionsFailed')}
        </AppText>
        <Pressable accessibilityRole="button" hitSlop={8} onPress={promotions.retry}>
          <AppText variant="captionStrong" color="textAccent">
            {t('checkout.retry')}
          </AppText>
        </Pressable>
      </View>
    );
  }
  return null;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
});
