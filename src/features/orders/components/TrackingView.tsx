import React, { useEffect, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';

import { Screen } from '../../../components/layout';
import { AppText, Icon, IconButton, type IconName } from '../../../components/ui';
import { useFooterInset } from '../../../hooks/useFooterInset';
import { colors, radii, SCREEN_GUTTER, spacing, surfaces } from '../../../theme';
import type { ProgressStep } from '../orderProgress';
import { OrderTimeline } from './OrderTimeline';

/**
 * The one screen for anything waiting on a restaurant: an order after Place
 * order, a table request after Reserve. The hero says where it stands at a
 * glance (waiting, done or turned down), the steps say what comes next, and
 * the summary says what was asked for.
 */

export type TrackingTone = 'waiting' | 'success' | 'danger';

const TONE: Record<TrackingTone, { fg: string; bg: string; ring: string }> = {
  waiting: { fg: colors.accent, bg: colors.accentSurface, ring: colors.accentSoft },
  success: { fg: colors.success, bg: colors.successSurface, ring: colors.successSurface },
  danger: { fg: colors.danger, bg: colors.dangerSurface, ring: colors.dangerSurface },
};

const HERO = 104;
const RING = HERO + 28;

export type TrackingViewProps = {
  tone: TrackingTone;
  icon: IconName;
  /** The pill above the title: "Request sent", "Waiting", "Confirmed". */
  status: string;
  title: string;
  text?: string;
  /** A top bar: what this is and where, with a way out. */
  header?: { eyebrow: string; title: string; onClose: () => void; closeLabel: string };
  summary?: ReactNode;
  steps?: readonly ProgressStep[];
  /** Anything particular to the flow, below the steps. */
  children?: ReactNode;
  note?: { icon: IconName; text: string };
  footer?: ReactNode;
};

export function TrackingView({
  tone,
  icon,
  status,
  title,
  text,
  header,
  summary,
  steps,
  children,
  note,
  footer,
}: TrackingViewProps) {
  const footerInset = useFooterInset();

  return (
    <Screen edges={['top']}>
      {header ? (
        <View style={styles.header}>
          <View style={styles.headerCopy}>
            <View style={styles.eyebrowRow}>
              <View style={styles.eyebrowDot} />
              <AppText variant="eyebrow" color="success">
                {header.eyebrow}
              </AppText>
            </View>
            <AppText variant="h3" numberOfLines={1}>
              {header.title}
            </AppText>
          </View>
          <IconButton name="close" variant="outline" size={40} accessibilityLabel={header.closeLabel} onPress={header.onClose} />
        </View>
      ) : null}

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Hero tone={tone} icon={icon} />

        <Animated.View entering={FadeInDown.delay(80).duration(320)} style={styles.headline}>
          <StatusPill tone={tone} label={status} />
          <AppText variant="h1" align="center">
            {title}
          </AppText>
          {text ? (
            <AppText variant="body" color="textMuted" align="center" style={styles.text}>
              {text}
            </AppText>
          ) : null}
        </Animated.View>

        {summary ? <Animated.View entering={FadeInDown.delay(160).duration(320)}>{summary}</Animated.View> : null}

        {steps ? (
          <Animated.View entering={FadeInDown.delay(240).duration(320)} style={styles.steps}>
            <OrderTimeline steps={steps} />
          </Animated.View>
        ) : null}

        {children}

        {note ? (
          <View style={styles.note}>
            <Icon name={note.icon} size={16} color={colors.accentPressed} />
            <AppText variant="caption" color="textMuted" style={styles.flex}>
              {note.text}
            </AppText>
          </View>
        ) : null}
      </ScrollView>

      {footer ? <View style={[styles.footer, { paddingBottom: footerInset }]}>{footer}</View> : null}
    </Screen>
  );
}

/** The big round mark: a turning dashed ring and a breathing glow while waiting, a pop when answered. */
function Hero({ tone, icon }: { tone: TrackingTone; icon: IconName }) {
  const reduceMotion = useReducedMotion();
  const waiting = tone === 'waiting';
  const spin = useSharedValue(0);
  const glow = useSharedValue(0);

  useEffect(() => {
    if (waiting && !reduceMotion) {
      spin.value = withRepeat(withTiming(1, { duration: 14000, easing: Easing.linear }), -1, false);
      glow.value = withRepeat(withTiming(1, { duration: 1800, easing: Easing.out(Easing.quad) }), -1, false);
    } else {
      cancelAnimation(spin);
      cancelAnimation(glow);
      glow.value = 0;
    }
    return () => {
      cancelAnimation(spin);
      cancelAnimation(glow);
    };
  }, [waiting, reduceMotion, spin, glow]);

  const ringStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value * 360}deg` }] }));
  const glowStyle = useAnimatedStyle(() => ({
    opacity: 0.5 * (1 - glow.value),
    transform: [{ scale: 1 + glow.value * 0.3 }],
  }));
  const colorsFor = TONE[tone];

  return (
    <View style={styles.heroBox}>
      {waiting ? <Animated.View style={[styles.glow, { backgroundColor: colorsFor.ring }, glowStyle]} /> : null}
      <Animated.View
        style={[
          styles.ring,
          { borderColor: waiting ? colorsFor.ring : colorsFor.fg },
          waiting ? styles.ringDashed : styles.ringSolid,
          ringStyle,
        ]}
      />
      {/* Keyed on the tone so an answer lands with a pop. */}
      <Animated.View key={tone} entering={reduceMotion ? undefined : ZoomIn.springify().damping(12)} style={[styles.hero, { backgroundColor: colorsFor.bg }]}>
        <Icon name={icon} size={44} color={colorsFor.fg} />
      </Animated.View>
    </View>
  );
}

function StatusPill({ tone, label }: { tone: TrackingTone; label: string }) {
  const colorsFor = TONE[tone];
  return (
    <View style={[styles.pill, { backgroundColor: colorsFor.bg }]}>
      <View style={[styles.pillDot, { backgroundColor: colorsFor.fg }]} />
      <AppText variant="label" style={[styles.pillText, { color: tone === 'waiting' ? colors.text : colorsFor.fg }]}>
        {label}
      </AppText>
    </View>
  );
}

/** A quiet way out under the steps, as the web has it: "Close (you won't see the confirmation here)". */
export function TrackingLink({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
      <Icon name={icon} size={15} color={colors.textMuted} />
      <AppText variant="captionStrong" color="textMuted">
        {label}
      </AppText>
    </Pressable>
  );
}

export type SummaryRow = { icon: IconName; text: string; strong?: boolean };

/**
 * What was asked for, in a soft card: a line or two with icons, and the
 * reference on the right ("Request #4"), which can be copied when it matters.
 */
export function TrackingSummary({
  rows,
  reference,
}: {
  rows: readonly SummaryRow[];
  reference?: { label: string; value: string; onPress?: () => void; actionLabel?: string };
}) {
  return (
    <View style={styles.summary}>
      <View style={styles.summaryRows}>
        {rows.map(row => (
          <View key={`${row.icon}-${row.text}`} style={styles.summaryRow}>
            <Icon name={row.icon} size={15} color={row.strong ? colors.accent : colors.textSubtle} />
            <AppText
              variant={row.strong ? 'bodyStrong' : 'caption'}
              color={row.strong ? 'text' : 'textMuted'}
              style={styles.flex}>
              {row.text}
            </AppText>
          </View>
        ))}
      </View>
      {reference ? (
        <Pressable
          disabled={!reference.onPress}
          onPress={reference.onPress}
          accessibilityRole={reference.onPress ? 'button' : undefined}
          accessibilityLabel={reference.actionLabel}
          style={({ pressed }) => [styles.reference, pressed && styles.pressed]}>
          <AppText variant="label" color="textSubtle" align="right" style={styles.referenceLabel}>
            {reference.label}
          </AppText>
          <AppText variant="h2">{reference.value}</AppText>
          {reference.actionLabel ? (
            <AppText variant="label" color="textAccent">
              {reference.actionLabel}
            </AppText>
          ) : null}
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: SCREEN_GUTTER,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  headerCopy: { flex: 1, gap: spacing.xxs },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  eyebrowDot: { width: 6, height: 6, borderRadius: radii.pill, backgroundColor: colors.success },

  content: { paddingHorizontal: SCREEN_GUTTER, paddingTop: spacing.xxl, paddingBottom: spacing.huge, gap: spacing.xl },

  heroBox: { width: RING, height: RING, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  glow: { position: 'absolute', width: HERO, height: HERO, borderRadius: radii.pill },
  ring: { position: 'absolute', width: RING, height: RING, borderRadius: radii.pill, borderWidth: 2 },
  ringDashed: { borderStyle: 'dashed' },
  ringSolid: { opacity: 0.35 },
  hero: { width: HERO, height: HERO, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },

  headline: { alignItems: 'center', gap: spacing.sm },
  text: { paddingHorizontal: spacing.lg },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
    marginBottom: spacing.xs,
  },
  pillDot: { width: 6, height: 6, borderRadius: radii.pill },
  pillText: { letterSpacing: 1.1, textTransform: 'uppercase' },

  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceMuted,
  },
  summaryRows: { flex: 1, gap: spacing.sm },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  // Narrow, so a long label ("Reservation number") wraps instead of squeezing the date.
  reference: { maxWidth: '38%', alignItems: 'flex-end', gap: 2 },
  referenceLabel: { letterSpacing: 1.1, textTransform: 'uppercase' },

  steps: { padding: spacing.lg, ...surfaces.card },

  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: colors.accentSurface,
  },
  footer: {
    gap: spacing.xs,
    paddingHorizontal: SCREEN_GUTTER,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
    backgroundColor: colors.surface,
  },
  link: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, paddingVertical: spacing.md },
  pressed: { opacity: 0.7 },
});
