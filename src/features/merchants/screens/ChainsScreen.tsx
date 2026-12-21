import React, { useCallback } from 'react';
import { FlatList, RefreshControl, Pressable, StyleSheet, View, type ListRenderItem } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { QueryBoundary, Screen, ScreenHeader } from '../../../components/layout';
import { AppImage, AppText, Icon, logoRowHeight, SkeletonFill, SkeletonLogoRow, SkeletonScreen } from '../../../components/ui';
import { colors, radii, SCREEN_GUTTER, spacing, surfaces } from '../../../theme';
import type { Chain } from '../../../types';
import type { RootStackParamList } from '../../../navigation/types';
import { useGetChainsQuery } from '../api/merchantsApi';
import { t } from '../../../i18n/setup';
import { usePullRefresh } from '../../network/usePullRefresh';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

/** Every multi-location brand. Reached from the home feed's "See all". */
export function ChainsScreen() {
  const navigation = useNavigation<Navigation>();
  const query = useGetChainsQuery();
  const { refreshing, onRefresh } = usePullRefresh(query.refetch);

  const openChain = useCallback(
    (chain: Chain) => navigation.navigate('Chain', { chainId: chain.id }),
    [navigation],
  );

  const renderChain = useCallback<ListRenderItem<Chain>>(
    ({ item }) => (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={item.name}
        onPress={() => openChain(item)}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
        <AppImage source={{ uri: item.logoUrl }} style={styles.logo} />
        <View style={styles.copy}>
          <AppText variant="h3" numberOfLines={1}>
            {item.name}
          </AppText>
          <AppText variant="caption" color="textMuted">
            {t('app.stores.locationsNearby', { count: item.locationCount })}
          </AppText>
        </View>
        <Icon name="chevronRight" size={16} color={colors.textMuted} />
      </Pressable>
    ),
    [openChain],
  );

  return (
    <Screen edges={['top', 'bottom']}>
      <ScreenHeader title={t('home.headings.brandsYouLove')} />
      <QueryBoundary {...query} refetch={onRefresh} refreshing={refreshing} skeleton={<ChainsSkeleton />} showBack={false}>
        {chains => (
          <FlatList
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
            data={chains}
            renderItem={renderChain}
            keyExtractor={chain => chain.id}
            contentContainerStyle={styles.content}
            ItemSeparatorComponent={Separator}
            showsVerticalScrollIndicator={false}
            ListHeaderComponent={
              <AppText variant="body" color="textMuted" style={styles.intro}>
                {t('app.stores.pickBrand')}
              </AppText>
            }
          />
        )}
      </QueryBoundary>
    </Screen>
  );
}

const Separator = () => <View style={styles.separator} />;

function ChainsSkeleton() {
  return (
    <SkeletonScreen style={styles.skeletonBody}>
      <AppText variant="body" color="textMuted" style={styles.intro}>
        {t('app.stores.pickBrand')}
      </AppText>
      <SkeletonFill
        itemHeight={logoRowHeight()}
        renderItem={index => <SkeletonLogoRow index={index} />}
      />
    </SkeletonScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: SCREEN_GUTTER, paddingBottom: spacing.huge },
  intro: { marginBottom: spacing.lg },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    padding: spacing.md,
    ...surfaces.card,
  },
  logo: { width: 68, height: 68, borderRadius: radii.md },
  copy: { flex: 1, gap: spacing.xxs },
  separator: { height: spacing.md },
  pressed: { opacity: 0.9 },
  skeletonBody: { padding: SCREEN_GUTTER },
});
