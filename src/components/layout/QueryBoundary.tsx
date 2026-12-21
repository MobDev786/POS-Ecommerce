import React, { type ReactElement, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { AppText, Button, IconButton } from '../ui';
import { spacing } from '../../theme';
import { t } from '../../i18n/setup';
import { loadErrorHintKey } from '../../services/api/loadErrorHint';
import { isUnreachable } from '../../features/network/unreachable';
import type { ApiError } from '../../services/api/baseQuery';

export type QueryBoundaryProps<TData> = {
  /**
   * Straight from an RTK Query hook result — spread the whole hook return in.
   * `data` is optional and `refetch` returns a promise-like, so both are typed
   * to match rather than forcing every caller to pick fields apart.
   */
  data?: TData;
  isLoading: boolean;
  isError: boolean;
  /** The query's error: says whether to blame the connection or the server. */
  error?: unknown;
  refetch: () => unknown;
  /** Shown while loading — a skeleton shaped like the real content. */
  skeleton?: ReactNode;
  /** A pull to refresh is under way (usePullRefresh): the skeleton shows again. */
  refreshing?: boolean;
  errorTitle?: string;
  /**
   * The error view's own back button. On by default, since most screens draw
   * theirs inside the content that failed; off for a screen whose header
   * (and back button) sits outside the boundary.
   */
  showBack?: boolean;
  children: (data: TData) => ReactElement | null;
};

/**
 * The one place loading and error states are handled.
 *
 * Every screen that reads from the API wraps its content in this, so the
 * three states look and behave identically everywhere and no screen can
 * forget the error path. The render prop means `children` only ever sees
 * defined data — no optional chaining through the whole tree.
 *
 * Offline, a page that was saved never gets here as an error (it loads from
 * the phone; see offlineFallback): this shows only for a page never saved,
 * with the offline banner saying why.
 */
export function QueryBoundary<TData>({
  data,
  isLoading,
  isError,
  error,
  refetch,
  skeleton,
  refreshing = false,
  errorTitle,
  showBack = true,
  children,
}: QueryBoundaryProps<TData>) {
  const navigation = useNavigation();

  if (isLoading || refreshing) {
    return <>{skeleton ?? null}</>;
  }

  if (isError || !data) {
    const offline = isError && isUnreachable((error ?? { status: -1 }) as ApiError);
    return (
      <View style={styles.fill}>
        {showBack && navigation.canGoBack() ? (
          <IconButton
            name="arrowLeft"
            accessibilityLabel={t('reservationPage.goBack')}
            variant="outline"
            size={40}
            style={styles.back}
            onPress={navigation.goBack}
          />
        ) : null}
        <View style={styles.centered}>
          <AppText variant="h2" align="center">
            {offline ? t('app.network.notSavedTitle') : (errorTitle ?? t('app.common.couldNotLoad'))}
          </AppText>
          <AppText variant="body" color="textMuted" align="center">
            {offline ? t('app.network.notSavedBody') : t(loadErrorHintKey(error))}
          </AppText>
          <Button label={t('restaurantPage.tryAgain')} fullWidth={false} onPress={refetch} />
        </View>
      </View>
    );
  }

  return children(data);
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  back: { position: 'absolute', top: spacing.sm, left: spacing.lg, zIndex: 1 },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.xl,
  },
});
