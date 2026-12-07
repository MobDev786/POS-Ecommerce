import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radii, SCREEN_GUTTER, shadows, spacing } from '../../theme';
import { Icon, type IconName } from './Icon';
import { AppText } from './Text';
import { toastBus, type ToastMessage } from './toastBus';

const SHOW_MS = 5000;

const LOOK: Record<ToastMessage['type'], { icon: IconName; color: string }> = {
  info: { icon: 'bell', color: colors.accent },
  success: { icon: 'check', color: colors.success },
  error: { icon: 'close', color: colors.danger },
};

/**
 * Draws toasts from toastBus at the top of the screen, one at a time, newest
 * first. Mounted once at the root. Tap to dismiss.
 */
export function ToastHost() {
  const insets = useSafeAreaInsets();
  const [queue, setQueue] = useState<ToastMessage[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => toastBus.subscribe(toast => setQueue(current => [...current, toast])), []);

  const current = queue[0];
  const next = useCallback(() => setQueue(rest => rest.slice(1)), []);

  useEffect(() => {
    if (!current) {
      return;
    }
    timer.current = setTimeout(next, SHOW_MS);
    return () => {
      if (timer.current) {
        clearTimeout(timer.current);
      }
    };
  }, [current, next]);

  if (!current) {
    return null;
  }
  const look = LOOK[current.type];

  return (
    <View pointerEvents="box-none" style={[styles.wrapper, { top: insets.top + spacing.sm }]}>
      <Animated.View key={current.key} entering={FadeInUp} exiting={FadeOutUp}>
        <Pressable
          accessibilityRole="alert"
          accessibilityLabel={`${current.title}. ${current.message}`}
          onPress={next}
          style={styles.toast}>
          <Icon name={look.icon} size={18} color={look.color} />
          <View style={styles.text}>
            <AppText variant="bodyStrong">{current.title}</AppText>
            <AppText variant="caption" color="textMuted">
              {current.message}
            </AppText>
          </View>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { position: 'absolute', left: SCREEN_GUTTER, right: SCREEN_GUTTER },
  toast: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.xl,
    backgroundColor: colors.surface,
    ...shadows.floating,
  },
  text: { flex: 1, gap: spacing.xxs },
});
