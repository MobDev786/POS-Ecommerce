import React, { memo, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { colors, radii, SCREEN_GUTTER, spacing } from '../../theme';
import { AppText } from './Text';
import { Icon } from './Icon';
import { t } from '../../i18n/setup';
import { bottomPadding } from '../../utils/bottomPadding';

export type SheetModalProps = {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
};

/**
 * A panel that rises from the bottom over a dimmed page.
 *
 * Used for choices that belong to the screen behind them — picking a delivery
 * time does not take you anywhere, so it should not look like it did. The
 * backdrop is tappable because a sheet with only one way out traps anyone who
 * opened it by accident.
 */
const OPEN = { duration: 260, easing: Easing.out(Easing.cubic) };
const CLOSE = { duration: 180, easing: Easing.in(Easing.cubic) };
/** Far enough to start off-screen before the sheet has been measured. */
const OFF_SCREEN = 2000;

/*
 * The slide is a transform on a sheet laid out at the bottom, started only
 * once the sheet has its size: no layout animation, which inside an Android
 * Modal chases the window while it is still being sized (the sheet would
 * jump up, drift, then settle seconds later). The window is edge-to-edge
 * from its first frame, so nothing resizes under the sheet either.
 */
function SheetModalBase({ visible, title, onClose, children }: SheetModalProps) {
  const insets = useSafeAreaInsets();
  // Stays mounted through the closing slide, then the Modal goes.
  const [mounted, setMounted] = useState(false);
  const shown = useRef(false);
  const offset = useSharedValue(OFF_SCREEN);
  const height = useSharedValue(OFF_SCREEN);
  const dim = useSharedValue(0);

  const mountedNow = useRef(mounted);
  mountedNow.current = mounted;

  useEffect(() => {
    if (visible) {
      if (mountedNow.current && !shown.current) {
        // Reopened while still sliding away: no new layout will come.
        shown.current = true;
        offset.value = withTiming(0, OPEN);
        dim.value = withTiming(1, OPEN);
      }
      setMounted(true);
      return;
    }
    if (!shown.current) {
      setMounted(false);
      return;
    }
    shown.current = false;
    dim.value = withTiming(0, CLOSE);
    offset.value = withTiming(height.value, CLOSE, finished => {
      if (finished) {
        runOnJS(setMounted)(false);
      }
    });
  }, [visible, dim, offset, height]);

  const onSheetLayout = useCallback(
    (event: LayoutChangeEvent) => {
      height.value = event.nativeEvent.layout.height;
      if (!visible || shown.current) {
        return;
      }
      shown.current = true;
      offset.value = height.value;
      offset.value = withTiming(0, OPEN);
      dim.value = withTiming(1, OPEN);
    },
    [visible, height, offset, dim],
  );

  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: offset.value }] }));
  const backdropStyle = useAnimatedStyle(() => ({ opacity: dim.value }));

  return (
    <Modal
      visible={mounted}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}>
      <View style={styles.fill}>
        <Animated.View style={[styles.backdrop, backdropStyle]}>
          <Pressable accessibilityLabel={t('checkout.close')} style={StyleSheet.absoluteFill} onPress={onClose} />
        </Animated.View>

        <Animated.View
          onLayout={onSheetLayout}
          style={[styles.sheet, { paddingBottom: bottomPadding(insets.bottom, spacing.lg) }, sheetStyle]}>
          <View style={styles.grabber} />

          <View style={styles.header}>
            <AppText variant="h2" style={styles.title}>
              {title}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('checkout.close')}
              hitSlop={10}
              onPress={onClose}
              style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
              <Icon name="close" size={15} color={colors.text} />
            </Pressable>
          </View>

          {children}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: colors.overlay },
  sheet: {
    paddingHorizontal: SCREEN_GUTTER,
    paddingTop: spacing.sm,
    borderTopLeftRadius: radii.xxl,
    borderTopRightRadius: radii.xxl,
    backgroundColor: colors.surface,
  },
  grabber: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.border,
    marginBottom: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  title: { flex: 1 },
  close: {
    width: 32,
    height: 32,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.7 },
});

export const SheetModal = memo(SheetModalBase);
