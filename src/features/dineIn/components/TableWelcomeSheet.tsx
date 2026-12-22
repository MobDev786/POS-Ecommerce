import React, { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  AccessibilityInfo,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import {
  GestureDetector,
  GestureHandlerRootView,
  usePanGesture,
} from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { fontFamilies } from '../../../theme/typography';
import {
  CALL_COIN,
  coinLabel,
  menuCoinHalo,
  ringLine,
  welcomeFocus,
  type CallCoinState,
} from '../tableWelcome';
import { AlertGlyph, CoinGlyph } from './welcome/CoinIcons';
import { COIN_TONES, WelcomeCoin } from './welcome/WelcomeCoin';
import { WelcomeHeader } from './welcome/WelcomeHeader';
import { EASE, keyframes, phase, useMotionAllowed, WELCOME } from './welcome/motion';
import { bottomPadding } from '../../../utils/bottomPadding';

export type TableWelcomeSheetProps = {
  /** The parent wants it shown. Turning false plays the exit first. */
  visible: boolean;
  tableId: number;
  restaurantName: string;
  callState: CallCoinState;
  /** Checking the venue before a call: the sending hint says so. */
  isLocating: boolean;
  secondsLeft: number;
  totalSeconds: number;
  error: string | null;
  /** What the scan did to an existing basket, if anything. */
  notice?: string | null;
  onCallWaiter: () => void;
  /** Both run once the exit has finished, never before. */
  onViewMenu: () => void;
  onClose: () => void;
  /** Mounted (true) through to the end of its exit (false). */
  onPresenceChange?: (present: boolean) => void;
};

type ExitKind = 'menu' | 'close' | 'external';

/** The entrance's last item ends at 300 + 750 ms. */
const ENTRANCE_MS = 1050;
const WIDE = 600;
const DIALOG_MAX = 520;
const COIN_MAX = 176;
const PAD = 20;
const GAP = 16;
const SHAKE_STOPS = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1];
const SHAKE_X = [0, -1, 2, -4, 4, -4, 4, -4, 2, -1, 0];

/**
 * The welcome a table link opens with, as on the web: a sheet that rises
 * with a staggered entrance, names the table and the restaurant, and offers
 * two coins — call a waiter, or view the menu. Every way out plays the exit
 * first; nothing closes it while a call is being sent.
 */
export function TableWelcomeSheet({
  visible,
  tableId,
  restaurantName,
  callState,
  isLocating,
  secondsLeft,
  totalSeconds,
  error,
  notice,
  onCallWaiter,
  onViewMenu,
  onClose,
  onPresenceChange,
}: TableWelcomeSheetProps) {
  const { t } = useTranslation();
  const motion = useMotionAllowed();
  const insets = useSafeAreaInsets();
  const { width, height: screenHeight } = useWindowDimensions();
  const dialog = width >= WIDE;

  const [mounted, setMounted] = useState(false);
  const closing = useRef<ExitKind | null>(null);
  const started = useRef(false);

  const clock = useSharedValue(0);
  const leave = useSharedValue(0);
  const drag = useSharedValue(0);
  const sheetHeight = useSharedValue(screenHeight);
  const shake = useSharedValue(0);
  const errorShown = useSharedValue(0);

  const callRef = useRef<ComponentRef<typeof View>>(null);
  const menuRef = useRef<ComponentRef<typeof View>>(null);

  // Read inside callbacks that outlive a render.
  const live = useRef({ motion, callState, onViewMenu, onClose, onPresenceChange });
  live.current = { motion, callState, onViewMenu, onClose, onPresenceChange };

  const sending = callState === 'sending';

  const focus = useCallback((target: 'call' | 'menu') => {
    const node = target === 'menu' ? menuRef.current : callRef.current;
    if (node) {
      AccessibilityInfo.sendAccessibilityEvent(node, 'focus');
    }
  }, []);

  const finish = useCallback((kind: ExitKind) => {
    setMounted(false);
    started.current = false;
    live.current.onPresenceChange?.(false);
    if (kind === 'menu') {
      live.current.onViewMenu();
    } else if (kind === 'close') {
      live.current.onClose();
    }
  }, []);

  const exit = useCallback(
    (kind: ExitKind) => {
      if (closing.current || (kind !== 'external' && live.current.callState === 'sending')) {
        return;
      }
      closing.current = kind;
      cancelAnimation(clock);
      if (!live.current.motion) {
        leave.value = 1;
        finish(kind);
        return;
      }
      leave.value = withTiming(
        1,
        { duration: dialog ? 200 : 220, easing: EASE.linear },
        done => {
          if (done) {
            runOnJS(finish)(kind);
          }
        },
      );
    },
    [clock, leave, dialog, finish],
  );

  const requestClose = useCallback(() => exit('close'), [exit]);
  const viewMenu = useCallback(() => exit('menu'), [exit]);

  // Open on `visible`; leave (with the exit) when the parent takes it away.
  useEffect(() => {
    if (visible && !mounted) {
      closing.current = null;
      started.current = false;
      clock.value = 0;
      leave.value = 0;
      drag.value = 0;
      shake.value = 0;
      setMounted(true);
      live.current.onPresenceChange?.(true);
      return;
    }
    if (!visible && mounted && !closing.current) {
      exit('external');
    }
  }, [visible, mounted, exit, clock, leave, drag, shake]);

  // The entrance starts once the sheet has its size, so it can rise its full height.
  const onSheetLayout = useCallback(
    (event: LayoutChangeEvent) => {
      sheetHeight.value = event.nativeEvent.layout.height;
      if (started.current) {
        return;
      }
      started.current = true;
      clock.value = live.current.motion
        ? withTiming(ENTRANCE_MS, { duration: ENTRANCE_MS, easing: EASE.linear })
        : ENTRANCE_MS;
      const target = welcomeFocus(live.current.callState);
      setTimeout(() => focus(target), live.current.motion ? 500 : 50);
    },
    [sheetHeight, clock, focus],
  );

  // Moments: a call that went through, or failed.
  const previous = useRef(callState);
  useEffect(() => {
    const before = previous.current;
    previous.current = callState;
    if (callState !== 'error') {
      errorShown.value = 0;
    }
    if (!mounted || before === callState) {
      return;
    }
    if (callState === 'sent') {
      focus('menu');
      AccessibilityInfo.announceForAccessibility(t('callWaiter.successMessage'));
    } else if (callState === 'error') {
      focus('call');
      AccessibilityInfo.announceForAccessibility(`${t('callWaiter.errorTitle')}. ${error ?? ''}`);
      if (motion) {
        shake.value = 0;
        shake.value = withTiming(1, { duration: 450, easing: EASE.linear });
        errorShown.value = withTiming(1, { duration: 250, easing: EASE.easeOut });
      } else {
        errorShown.value = 1;
      }
    }
  }, [callState, mounted, error, motion, t, focus, shake, errorShown]);

  const pan = usePanGesture({
    enabled: mounted && !dialog && !sending,
    activeOffsetY: 12,
    failOffsetX: [-24, 24],
    onUpdate: event => {
      'worklet';
      drag.value = Math.max(0, event.translationY);
    },
    onDeactivate: event => {
      'worklet';
      if (drag.value > sheetHeight.value * 0.25 || event.velocityY > 900) {
        runOnJS(requestClose)();
      } else {
        drag.value = withSpring(0, { damping: 18, stiffness: 220 });
      }
    },
  });

  const backdropStyle = useAnimatedStyle(() => {
    const shown = EASE.easeOut(phase(clock.value, 0, 300));
    const dragged = 1 - Math.min(1, drag.value / Math.max(1, sheetHeight.value)) * 0.6;
    return { opacity: shown * dragged * (1 - EASE.easeIn(leave.value)) };
  });

  const sheetStyle = useAnimatedStyle(() => {
    if (dialog) {
      const p = phase(clock.value, 0, 500);
      const e = EASE.dialog(p);
      const q = EASE.exit(leave.value);
      return {
        opacity: Math.min(1, p * 1.6) * (1 - q),
        transform: [
          { translateY: 20 * (1 - e) + 12 * q },
          { scale: (0.94 + 0.06 * e) * (1 - 0.04 * q) },
        ],
      };
    }
    const height = sheetHeight.value + 40;
    const y = height * (1 - EASE.out(phase(clock.value, 0, 460))) + drag.value;
    return { transform: [{ translateY: y + (height - y) * EASE.exit(leave.value) }] };
  });

  const promptStyle = useAnimatedStyle(() => {
    const p = EASE.out(phase(clock.value, 160, 550));
    return { opacity: p, transform: [{ translateY: 14 * (1 - p) }] };
  });

  const callBlockStyle = useAnimatedStyle(() => {
    const p = phase(clock.value, 200, 750);
    const s = EASE.spring(p);
    return {
      opacity: Math.min(1, p * 2),
      transform: [
        { translateX: keyframes(shake.value, SHAKE_STOPS, SHAKE_X, EASE.shake) },
        { scale: 0.6 + 0.4 * s },
        { rotate: `${-35 * (1 - s)}deg` },
      ],
    };
  });

  const menuBlockStyle = useAnimatedStyle(() => {
    const p = phase(clock.value, 300, 750);
    const s = EASE.spring(p);
    return {
      opacity: Math.min(1, p * 2),
      transform: [{ scale: 0.6 + 0.4 * s }, { rotate: `${-35 * (1 - s)}deg` }],
    };
  });

  const errorStyle = useAnimatedStyle(() => ({ opacity: errorShown.value }));

  const sheetWidth = dialog ? Math.min(DIALOG_MAX, width - 48) : width;
  const coinSize = Math.min(COIN_MAX, Math.floor((sheetWidth - PAD * 2 - GAP) / 2) - 8);

  const call = CALL_COIN[callState];
  const callTitle = t(call.title);
  const callHint = callState === 'sending' && isLocating ? t('venueCheck.checking') : t(call.hint);
  const callTone = COIN_TONES[call.tone];
  const tableLabel = t('callWaiter.table', { table: tableId });
  const menuTitle = t('callWaiter.menuOption');
  const menuHint = t('callWaiter.menuOptionHint');

  return (
    <Modal
      visible={mounted}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={requestClose}
    >
      <GestureHandlerRootView style={styles.fill}>
        <View style={[styles.fill, dialog ? styles.centred : styles.bottom]}>
          <Animated.View style={[styles.backdrop, backdropStyle]}>
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={requestClose}
              accessibilityLabel={t('callWaiter.close')}
            />
          </Animated.View>

          <GestureDetector gesture={pan}>
            <Animated.View
              accessibilityViewIsModal
              onLayout={onSheetLayout}
              style={[
                styles.sheet,
                dialog
                  ? [styles.dialog, { width: sheetWidth }]
                  : { paddingBottom: bottomPadding(insets.bottom, PAD) },
                sheetStyle,
              ]}
            >
              {dialog ? null : <View style={styles.handle} />}

              <WelcomeHeader
                tableLabel={tableLabel}
                title={t('callWaiter.welcomeTitle')}
                restaurantName={restaurantName}
                closeLabel={t('callWaiter.close')}
                closeDisabled={sending}
                onClose={requestClose}
                clock={clock}
                motion={motion}
              />

              <Animated.Text style={[styles.prompt, promptStyle]}>
                {t('callWaiter.welcomeMessage').toUpperCase()}
              </Animated.Text>

              {notice ? <Text style={styles.notice}>{notice}</Text> : null}

              <View style={styles.grid}>
                <Animated.View style={[styles.block, callBlockStyle]}>
                  <WelcomeCoin
                    ref={callRef}
                    tone={call.tone}
                    size={coinSize}
                    ringText={ringLine(t(call.ring))}
                    busy={sending}
                    halo={call.halo}
                    disabled={call.disabled}
                    cooldown={
                      callState === 'sent' ? { secondsLeft, total: totalSeconds } : null
                    }
                    motion={motion}
                    accessibilityLabel={coinLabel(callTitle, callHint)}
                    onPress={onCallWaiter}
                  >
                    <CoinGlyph
                      key={call.icon}
                      icon={call.icon}
                      size={Math.round(coinSize * 0.22)}
                      color={callTone.text}
                      motion={motion}
                    />
                    <Text style={[styles.caption, { color: callTone.text }]}>
                      {call.caption === 'seconds'
                        ? t('app.callWaiter.seconds', { seconds: secondsLeft })
                        : tableLabel}
                    </Text>
                  </WelcomeCoin>
                  <Text
                    style={[styles.title, callState === 'sent' && { color: WELCOME.basil }]}
                  >
                    {callTitle}
                  </Text>
                  <Text style={styles.hint}>{callHint}</Text>
                </Animated.View>

                <Animated.View style={[styles.block, menuBlockStyle]}>
                  <WelcomeCoin
                    ref={menuRef}
                    tone="navy"
                    size={coinSize}
                    ringText={ringLine(t('callWaiter.tapToMenu'))}
                    halo={menuCoinHalo(callState)}
                    disabled={sending}
                    motion={motion}
                    accessibilityLabel={coinLabel(menuTitle, menuHint)}
                    onPress={viewMenu}
                  >
                    <CoinGlyph
                      icon="cutlery"
                      size={Math.round(coinSize * 0.22)}
                      color={WELCOME.butter}
                      motion={motion}
                    />
                    <Text style={[styles.caption, { color: WELCOME.butter }]}>
                      {t('callWaiter.menuShort')}
                    </Text>
                  </WelcomeCoin>
                  <Text style={styles.title}>{menuTitle}</Text>
                  <Text style={styles.hint}>{menuHint}</Text>
                </Animated.View>
              </View>

              {callState === 'error' ? (
                <Animated.View
                  style={[styles.error, errorStyle]}
                  accessibilityLiveRegion="polite"
                >
                  <AlertGlyph size={18} color={WELCOME.cherry} />
                  <Text style={styles.errorText}>
                    {t('callWaiter.errorTitle')}. {error}
                  </Text>
                </Animated.View>
              ) : null}
            </Animated.View>
          </GestureDetector>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  bottom: { justifyContent: 'flex-end' },
  centred: { justifyContent: 'center', alignItems: 'center' },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(2,26,40,0.6)',
  },
  sheet: {
    maxHeight: '94%',
    backgroundColor: WELCOME.white,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingHorizontal: PAD,
    paddingTop: 10,
  },
  dialog: { borderRadius: 32, paddingBottom: PAD },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 6,
    borderRadius: 3,
    backgroundColor: WELCOME.line,
    marginBottom: 12,
  },
  prompt: {
    marginTop: 20,
    marginHorizontal: 4,
    fontFamily: fontFamilies.bold,
    fontSize: 11,
    letterSpacing: 1.8,
    color: WELCOME.muted,
  },
  notice: {
    marginTop: 8,
    marginHorizontal: 4,
    fontFamily: fontFamilies.regular,
    fontSize: 12,
    color: WELCOME.muted,
  },
  grid: { flexDirection: 'row', gap: GAP, marginTop: 18 },
  block: { flex: 1, alignItems: 'center' },
  caption: {
    fontFamily: fontFamilies.bold,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  title: {
    marginTop: 14,
    fontFamily: fontFamilies.bold,
    fontSize: 14,
    color: WELCOME.ink,
    textAlign: 'center',
  },
  hint: {
    marginTop: 3,
    fontFamily: fontFamilies.regular,
    fontSize: 12,
    lineHeight: 16,
    color: WELCOME.muted,
    textAlign: 'center',
  },
  error: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 16,
    padding: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(220,132,31,0.08)',
  },
  errorText: {
    flex: 1,
    fontFamily: fontFamilies.semibold,
    fontSize: 12.5,
    color: WELCOME.ink,
  },
});
