import React, { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import {
  AccessibilityInfo,
  AppState,
  Image,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  View,
  useWindowDimensions,
  type ScrollViewInstance,
} from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';

import { AppText, Icon } from '../../../components/ui';
import { fontFamilies } from '../../../theme/typography';
import i18n, { t } from '../../../i18n/setup';
import type { RootStackParamList } from '../../../navigation/types';
import { MicButton } from '../components/MicButton';
import { NoteChips } from '../components/NoteChips';
import { ReviewSheet } from '../components/ReviewSheet';
import { SuggestionChips } from '../components/SuggestionChips';
import { SpeechBubble } from '../components/SpeechBubble';
import { VoiceWave } from '../components/VoiceWave';
import { RIG_SIZE, WaiterRig, type WaiterPose } from '../components/WaiterRig';
import { DESIGN_WIDTH, useStageUnit, voiceColors } from '../components/voiceStyle';
import { micAllowed } from '../nativeSpeech';
import { listenLocale } from '../speechLocale';
import { useGetMerchantQuery } from '../../merchants/api/merchantsApi';
import { useVoiceAddToCart } from '../useVoiceAddToCart';
import { createOrderParser, createSpeechSource } from '../voiceDeps';
import { clearVoiceDraft, readVoiceDraft, saveVoiceDraft, voiceDraftKey } from '../voiceDraft';
import { resumeVoiceOrder, voiceOrderReducer, type VoicePhase } from '../voiceOrderReducer';
import { createVoiceSession } from '../voiceSession';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

/** The complete words stay in the panel this long before the order card rises. */
const HOLD_WORDS_MS = 1200;

const ROOM = require('../../../assets/images/voice/room.webp');

/** The design's waiter scale and place for each half of the story. */
const SEATED = { s: 0.9, y: 132 };
/** The order card's top never comes above here (design points): under the hand holding his notepad, so his face and the notepad stay in view. */
const CARD_TOP = 425;
const STANDING = { s: 0.95, y: 167 };
const rigLeft = (s: number) => 195 - 215 * s;

const POSE: Record<VoicePhase, WaiterPose> = {
  arriving: 'arrive',
  idle: 'idle',
  listening: 'listen',
  review: 'review',
  missed: 'missed',
};

const BUBBLE: Record<VoicePhase, string> = {
  arriving: 'app.voiceOrder.greeting',
  idle: 'app.voiceOrder.greeting',
  listening: 'app.voiceOrder.writing',
  review: 'app.voiceOrder.gotIt',
  missed: 'app.voiceOrder.missed',
};

/**
 * Order by voice, for delivery and for the table: a waiter walks in, listens,
 * notes each item on the table and reads the order back.
 */
export function VoiceOrderScreen() {
  const navigation = useNavigation<Navigation>();
  const { params } = useRoute<RouteProp<RootStackParamList, 'VoiceOrder'>>();
  const { context } = params;
  const insets = useSafeAreaInsets();
  const { height: screenHeight } = useWindowDimensions();
  const u = useStageUnit();
  const reduceMotion = useReducedMotion();

  // An order already said here and not yet in the cart opens again for review.
  const draftKey = voiceDraftKey(context);
  const [state, dispatch] = useReducer(voiceOrderReducer, readVoiceDraft(draftKey), resumeVoiceOrder);
  const { phase } = state;
  useEffect(() => saveVoiceDraft(draftKey, state.items), [draftKey, state.items]);
  const level = useSharedValue(0);

  // The restaurant's menu, already loaded by its screen: what was said is read against it.
  const { data: detail } = useGetMerchantQuery(context.restaurantId);
  const menu = useMemo(
    () => (detail ? [...detail.popular, ...detail.sections.flatMap(section => section.products)] : []),
    [detail],
  );
  const parser = useMemo(() => createOrderParser(menu), [menu]);
  const parserRef = useRef(parser);
  parserRef.current = parser;
  // The menu's names, so the recogniser listens out for them.
  const namesRef = useRef<string[]>([]);
  namesRef.current = useMemo(() => [...new Set(menu.map(product => product.name))], [menu]);

  const session = useMemo(
    () =>
      createVoiceSession({
        source: createSpeechSource(),
        parser: {
          parse: text => parserRef.current.parse(text),
          suggest: text => parserRef.current.suggest?.(text) ?? [],
        },
        locale: () => listenLocale(i18n.language),
        hints: () => namesRef.current,
        holdMs: HOLD_WORDS_MS,
        dispatch,
        onLevel: value => {
          level.value = withTiming(value, { duration: 90 });
        },
      }),
    [level],
  );
  useEffect(() => () => session.dispose(), [session]);

  // Said out loud for screen readers too, as it changes.
  // The mic refused or no speech recognition on the phone: say so, not "it's noisy".
  const micOff = phase === 'missed' && (state.problem === 'denied' || state.problem === 'unavailable');
  const bubble = t(micOff ? 'app.voiceOrder.micOff' : BUBBLE[phase]);
  const askSettings = phase === 'missed' && state.problem === 'denied';
  // Back from the phone's settings with the mic allowed: carry on listening.
  useEffect(() => {
    if (!askSettings) {
      return;
    }
    const subscription = AppState.addEventListener('change', next => {
      if (next === 'active') {
        micAllowed().then(allowed => allowed && session.listen());
      }
    });
    return () => subscription.remove();
  }, [askSettings, session]);
  const missedHint =
    state.problem === 'denied'
      ? 'app.voiceOrder.deniedHint'
      : state.problem === 'unavailable'
        ? 'app.voiceOrder.unavailableHint'
        : 'app.voiceOrder.missedHint';
  useEffect(() => {
    if (Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(bubble);
    }
  }, [bubble]);

  const onArrived = useCallback(() => dispatch({ type: 'arrived' }), []);
  const pick = useCallback((key: string) => dispatch({ type: 'pick', key }), []);
  const dismiss = useCallback((key: string) => dispatch({ type: 'dismiss', key }), []);
  const clearSuggestions = useCallback(() => dispatch({ type: 'dismissAll' }), []);
  const close = useCallback(() => {
    session.dispose();
    navigation.goBack();
  }, [navigation, session]);
  // The order takes the basket's place, then the menu shows it in the basket bar.
  const added = useCallback(() => {
    clearVoiceDraft(draftKey);
    close();
  }, [draftKey, close]);
  const cart = useVoiceAddToCart(detail, added);
  const addToCart = useCallback(() => cart.addToCart(state.items), [cart, state.items]);

  // The waiter stands back while waiting, and steps up to the table once listening.
  const standing = phase === 'arriving' || phase === 'idle';
  const step = useSharedValue(standing ? 1 : 0);
  useEffect(() => {
    step.value = reduceMotion ? (standing ? 1 : 0) : withTiming(standing ? 1 : 0, { duration: 450, easing: Easing.inOut(Easing.cubic) });
  }, [standing, step, reduceMotion]);
  const rigScale = 0.34 * SEATED.s * u;
  // Worked out here: the animated style runs on the UI thread and can't call back into JS.
  const standX = (rigLeft(STANDING.s) - rigLeft(SEATED.s)) * u;
  const standY = (STANDING.y - SEATED.y) * u;
  const standScale = STANDING.s / SEATED.s - 1;
  const rigStyle = useAnimatedStyle(() => {
    const p = step.value;
    return {
      transform: [{ translateX: standX * p }, { translateY: standY * p }, { scale: 1 + standScale * p }],
    };
  });

  // The panel's words fade in once he has arrived.
  const intro = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    if (!reduceMotion) {
      intro.value = withDelay(1500, withTiming(1, { duration: 300 }));
    }
  }, [intro, reduceMotion]);
  const introStyle = useAnimatedStyle(() => ({ opacity: intro.value }));

  const atTable = phase === 'listening' || phase === 'missed';
  // Sitting at the table: what he has noted shows on it.
  const seated = atTable || phase === 'review';
  const transcriptRef = useRef<ScrollViewInstance>(null);
  const haloY = standing ? 360 : 320;
  const pillLabel = context.type === 'dineIn' ? context.tableLabel : context.restaurantName;

  return (
    <View style={styles.root}>
      <StatusBar barStyle="dark-content" />
      <Image source={ROOM} style={{ width: DESIGN_WIDTH * u, height: 620 * u }} resizeMode="cover" />

      <Svg pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="halo">
            <Stop offset="0" stopColor="#FFF8EC" stopOpacity={0.95} />
            <Stop offset="0.55" stopColor="#FFF3DF" stopOpacity={0.6} />
            <Stop offset="1" stopColor="#FFF3DF" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={195 * u} cy={haloY * u} r={170 * u} fill="url(#halo)" />
      </Svg>

      <Animated.View
        pointerEvents="none"
        style={[
          styles.rig,
          { left: rigLeft(SEATED.s) * u, top: SEATED.y * u, width: RIG_SIZE * rigScale, height: RIG_SIZE * rigScale },
          rigStyle,
        ]}>
        <WaiterRig
          scale={rigScale}
          pose={POSE[phase]}
          noted={state.heard.length}
          reduceMotion={reduceMotion}
          enterFrom={340 * u}
          onArrived={onArrived}
        />
      </Animated.View>

      {/* The tail stays on his head: the bubble's top is its height lower than the head. */}
      <View style={[styles.bubble, { top: (standing ? 124 : 112) * u }]} pointerEvents="none">
        {phase === 'arriving' ? (
          <Animated.View style={introStyle}>
            <SpeechBubble text={bubble} size="large" u={u} reduceMotion={reduceMotion} />
          </Animated.View>
        ) : (
          <SpeechBubble text={bubble} size={standing ? 'large' : 'small'} u={u} reduceMotion={reduceMotion} />
        )}
      </View>

      {/* The table is always in front of him: he is drawn only to the waist, and it hides the cut. */}
      <Svg pointerEvents="none" width={DESIGN_WIDTH * u} height={142 * u} viewBox="0 498 390 142" style={[styles.abs, { top: 498 * u }]}>
        <Path d="M0 520Q195 498 390 520V640H0Z" fill="#8A4F1E" />
        <Path d="M0 527Q195 505 390 527V640H0Z" fill="#C07C3C" />
        <Path
          d="M-5 549Q195 527 395 549M-5 575Q195 553 395 575M-5 601Q195 579 395 601"
          stroke="#A9672C"
          strokeWidth={1.5}
          opacity={0.6}
          fill="none"
        />
      </Svg>
      {seated ? (
        <View style={[styles.abs, styles.notes, { top: 496 * u }]} pointerEvents="none">
          <NoteChips items={state.heard} u={u} reduceMotion={reduceMotion} />
        </View>
      ) : null}

      <View style={[styles.topBar, { top: insets.top + 8 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('app.voiceOrder.close')}
          hitSlop={8}
          onPress={close}
          style={({ pressed }) => [styles.close, pressed && styles.dim]}>
          <Icon name="close" size={18} color={voiceColors.navy} />
        </Pressable>
        {/* Where the order goes: a quiet navy tag, so it never reads as a second speech bubble. */}
        <View style={styles.pill}>
          <Icon name={context.type === 'dineIn' ? 'pin' : 'store'} size={16} color={voiceColors.peachDeep} />
          <AppText style={styles.pillText} numberOfLines={1}>
            {pillLabel}
          </AppText>
        </View>
      </View>

      {standing ? (
        <View style={[styles.panel, { borderTopLeftRadius: 36 * u, borderTopRightRadius: 36 * u, paddingBottom: insets.bottom + 28 * u }]}>
          <Animated.View style={[styles.center, introStyle]}>
            <AppText style={[styles.title, { fontSize: 22 * u, lineHeight: 28 * u }]} accessibilityRole="header">
              {t('app.voiceOrder.title')}
            </AppText>
            <AppText style={[styles.hint, { fontSize: 15 * u, lineHeight: 22 * u, marginTop: 6 * u }]}>
              {t('app.voiceOrder.hint')}
            </AppText>
          </Animated.View>
          <View style={[styles.center, { marginTop: 22 * u, height: 84 * u }]}>
            {phase === 'idle' ? (
              <MicButton radius={42 * u} label={t('app.voiceOrder.start')} ringing reduceMotion={reduceMotion} onPress={session.listen} />
            ) : null}
          </View>
        </View>
      ) : null}

      {atTable ? (
        <View style={[styles.panel, { borderTopLeftRadius: 36 * u, borderTopRightRadius: 36 * u, paddingTop: 24 * u, paddingBottom: insets.bottom + 24 * u }]}>
          <View style={[styles.center, { minHeight: 52 * u, paddingHorizontal: 24 * u }]}>
            {phase === 'listening' ? (
              // All of it, as it is heard; the latest words stay in view.
              <ScrollView
                ref={transcriptRef}
                style={[styles.transcript, { maxHeight: 25 * u * 4 }]}
                showsVerticalScrollIndicator={false}
                onContentSizeChange={() => transcriptRef.current?.scrollToEnd({ animated: !reduceMotion })}>
                <AppText
                  style={[styles.said, { fontSize: 17 * u, lineHeight: 25 * u }, !state.transcript && styles.waiting]}
                  accessibilityLiveRegion="polite">
                  {state.transcript || t('app.voiceOrder.listeningHint')}
                </AppText>
              </ScrollView>
            ) : state.suggestions.length > 0 && !micOff ? (
              // Nothing found, but close to something on the menu.
              <SuggestionChips
                items={state.suggestions}
                u={u}
                onPick={pick}
                onDismiss={dismiss}
                onClear={clearSuggestions}
                onNavy
              />
            ) : (
              <AppText style={[styles.said, { fontSize: 17 * u, lineHeight: 25 * u }]}>{t(missedHint)}</AppText>
            )}
          </View>
          <View style={[styles.center, { marginVertical: 12 * u, minHeight: 40 * u }]}>
            {askSettings ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => Linking.openSettings()}
                style={({ pressed }) => [styles.settings, { height: 40 * u, borderRadius: 20 * u, paddingHorizontal: 20 * u }, pressed && styles.dim]}>
                <AppText style={[styles.settingsText, { fontSize: 15 * u }]}>{t('app.voiceOrder.openSettings')}</AppText>
              </Pressable>
            ) : (
              <VoiceWave u={u} level={level} active={phase === 'listening'} reduceMotion={reduceMotion} />
            )}
          </View>
          <View style={[styles.controls, { gap: 43 * u }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('app.voiceOrder.cancel')}
              onPress={session.cancel}
              style={({ pressed }) => [styles.round, styles.cancel, { width: 56 * u, height: 56 * u, borderRadius: 28 * u }, pressed && styles.dim]}>
              <Icon name="close" size={18 * u} color={voiceColors.white} />
            </Pressable>
            {/* Mic refused: Open settings is the way on; listening starts again on the way back. */}
            {askSettings ? null : phase === 'missed' ? (
              <MicButton radius={36 * u} label={t('app.voiceOrder.tryAgain')} ringing reduceMotion={reduceMotion} onPress={session.listen} />
            ) : (
              <MicButton radius={36 * u} label={t('app.voiceOrder.listening')} ringing reduceMotion={reduceMotion} disabled />
            )}
            {phase === 'listening' ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('app.voiceOrder.done')}
                onPress={session.done}
                style={({ pressed }) => [styles.round, styles.done, { width: 56 * u, height: 56 * u, borderRadius: 28 * u }, pressed && styles.dim]}>
                <Icon name="check" size={20 * u} color={voiceColors.navy} />
              </Pressable>
            ) : askSettings ? null : (
              <View style={{ width: 56 * u }} />
            )}
          </View>
        </View>
      ) : null}

      {phase === 'review' ? (
        <ReviewSheet
          items={state.items}
          u={u}
          bottomInset={insets.bottom}
          maxHeight={screenHeight - CARD_TOP * u}
          reduceMotion={reduceMotion}
          onQuantity={(key, delta) => dispatch({ type: 'quantity', key, delta })}
          onRemove={key => dispatch({ type: 'remove', key })}
          suggestions={state.suggestions}
          onPick={pick}
          onDismiss={dismiss}
          onClear={clearSuggestions}
          onAddMore={session.listen}
          onAddToCart={addToCart}
          busy={cart.busy}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: voiceColors.peach, overflow: 'hidden' },
  abs: { position: 'absolute', left: 0, right: 0 },
  rig: { position: 'absolute', transformOrigin: 'left top' },
  bubble: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  notes: { alignItems: 'center' },
  topBar: {
    position: 'absolute',
    left: 20,
    right: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  close: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: voiceColors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    maxWidth: '60%',
    height: 44,
    paddingHorizontal: 20,
    gap: 8,
    borderRadius: 22,
    backgroundColor: 'rgba(5, 49, 74, 0.85)',
    flexDirection: 'row',
    alignItems: 'center',
  },
  pillText: { fontFamily: fontFamilies.bold, fontSize: 15, color: voiceColors.white, flexShrink: 1 },
  panel: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: voiceColors.navy, paddingTop: 34 },
  center: { alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fontFamilies.extrabold, color: voiceColors.white, textAlign: 'center' },
  hint: { fontFamily: fontFamilies.medium, color: voiceColors.textOnNavyMuted, textAlign: 'center', maxWidth: 300 },
  said: { fontFamily: fontFamilies.semibold, color: voiceColors.white, textAlign: 'center' },
  waiting: { color: voiceColors.textOnNavyMuted },
  transcript: { alignSelf: 'stretch' },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  round: { alignItems: 'center', justifyContent: 'center' },
  cancel: { backgroundColor: voiceColors.navyRaised },
  done: { backgroundColor: voiceColors.white },
  dim: { opacity: 0.7 },
  settings: { justifyContent: 'center', backgroundColor: voiceColors.navyRaised },
  settingsText: { fontFamily: fontFamilies.bold, color: voiceColors.white },
});
