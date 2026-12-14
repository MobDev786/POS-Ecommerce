import React, { type ReactElement, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, Button } from '../ui';
import { spacing } from '../../theme';
import { t } from '../../i18n/setup';
import { loadErrorHintKey } from '../../services/api/loadErrorHint';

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
  errorTitle?: string;
  children: (data: TData) => ReactElement | null;
};

/**
 * The one place loading and error states are handled.
 *
 * Every screen that reads from the API wraps its content in this, so the
 * three states look and behave identically everywhere and no screen can
 * forget the error path. The render prop means `children` only ever sees
 * defined data — no optional chaining through the whole tree.
 */
export function QueryBoundary<TData>({
  data,
  isLoading,
  isError,
  error,
  refetch,
  skeleton,
  errorTitle,
  children,
}: QueryBoundaryProps<TData>) {
  if (isLoading) {
    return <>{skeleton ?? null}</>;
  }

  if (isError || !data) {
    return (
      <View style={styles.centered}>
        <AppText variant="h2" align="center">
          {errorTitle ?? t('app.common.couldNotLoad')}
        </AppText>
        <AppText variant="body" color="textMuted" align="center">
          {t(loadErrorHintKey(error))}
        </AppText>
        <Button label={t('restaurantPage.tryAgain')} fullWidth={false} onPress={refetch} />
      </View>
    );
  }

  return children(data);
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.xl,
  },
});
