import React, { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText, Icon, Logo, SearchBar } from '../../../components/ui';
import { colors, radii, SCREEN_GUTTER, spacing } from '../../../theme';
import { t } from '../../../i18n/setup';
import { LanguageButton } from '../../account/components/LanguageButton';

export type HomeHeaderProps = {
  deliverTo: string;
  onChangeAddress: () => void;
  onSearchPress: () => void;
};

function HomeHeaderBase({ deliverTo, onChangeAddress, onSearchPress }: HomeHeaderProps) {
  return (
    <View style={styles.wrapper}>
      <View style={styles.topRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('app.home.deliveringTo', { place: deliverTo })}
          onPress={onChangeAddress}
          style={styles.address}>
          <View style={styles.pin}>
            <Icon name="pin" size={16} color={colors.accentPressed} />
          </View>
          <View style={styles.addressText}>
            <AppText variant="label" color="textMuted">
              {t('checkout.deliverTo')}
            </AppText>
            <View style={styles.addressRow}>
              <AppText variant="bodyStrong" numberOfLines={1} style={styles.shrink}>
                {deliverTo}
              </AppText>
              <Icon name="chevronDown" size={14} color={colors.text} />
            </View>
          </View>
        </Pressable>

        <View style={styles.trailing}>
          <LanguageButton />
          <Logo size={42} elevated />
        </View>
      </View>

      <SearchBar
        placeholder={t('nav.searchPlaceholder')}
        onPress={onSearchPress}
        style={styles.search}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { paddingHorizontal: SCREEN_GUTTER, paddingTop: spacing.md, gap: spacing.lg },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  address: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexShrink: 1 },
  trailing: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  pin: {
    width: 38,
    height: 38,
    borderRadius: radii.pill,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addressText: { flexShrink: 1 },
  addressRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  shrink: { flexShrink: 1 },
  search: { marginBottom: spacing.md },
});

export const HomeHeader = memo(HomeHeaderBase);
