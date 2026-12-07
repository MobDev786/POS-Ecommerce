import React, { memo, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Path, RadialGradient, Stop, Text as SvgText, TextPath } from 'react-native-svg';

export type DiscTone = 'copper' | 'ocean';

const TONES: Record<DiscTone, { light: string; mid: string; dark: string; ink: string; halo: string }> = {
  copper: { light: '#F2B77E', mid: '#D08A4C', dark: '#7E4521', ink: '#3B1F0E', halo: 'rgba(224, 146, 84, 0.14)' },
  ocean: { light: '#3F8FBB', mid: '#1E6590', dark: '#0B3550', ink: '#FFFFFF', halo: 'rgba(30, 101, 144, 0.12)' },
};

export type TableDiscProps = {
  tone: DiscTone;
  size: number;
  /** Runs around the rim, repeated: "TAP TO CALL A WAITER". */
  ringText: string;
  /** The icon and label in the middle. */
  children: ReactNode;
  accessibilityLabel: string;
  disabled?: boolean;
  loading?: boolean;
  onPress: () => void;
};

/**
 * A round, pressable disc with its instruction running around the rim, as
 * the web's table welcome draws its two choices: a radial gradient for the
 * metal, an inner groove, and the label set on a circular path.
 */
function TableDiscBase({
  tone,
  size,
  ringText,
  children,
  accessibilityLabel,
  disabled = false,
  loading = false,
  onPress,
}: TableDiscProps) {
  const t = TONES[tone];
  const c = size / 2;
  const ringRadius = c * 0.8;
  const fontSize = Math.max(9, size * 0.068);
  // Two passes of the phrase fill the rim, as on the web, spaced to meet end
  // to start (uppercase Nunito runs about 0.6 em a glyph).
  const ring = `${ringText} • ${ringText} • `;
  const letterSpacing = Math.max(0.5, (2 * Math.PI * ringRadius) / ring.length - fontSize * 0.6);
  const id = `disc-${tone}`;
  const circlePath = `M ${c},${c - ringRadius} a ${ringRadius},${ringRadius} 0 1,1 -0.01,0`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled, busy: loading }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.halo,
        { width: size + 24, height: size + 24, borderRadius: (size + 24) / 2, backgroundColor: t.halo },
        { transform: [{ scale: pressed ? 0.96 : 1 }], opacity: disabled ? 0.6 : 1 },
      ]}
    >
      <View style={[styles.shadow, { width: size, height: size, borderRadius: c }]}>
        <Svg width={size} height={size}>
          <Defs>
            <RadialGradient id={`${id}-metal`} cx="38%" cy="30%" r="75%">
              <Stop offset="0" stopColor={t.light} />
              <Stop offset="0.55" stopColor={t.mid} />
              <Stop offset="1" stopColor={t.dark} />
            </RadialGradient>
            <Path id={`${id}-ring`} d={circlePath} />
          </Defs>
          <Circle cx={c} cy={c} r={c} fill={`url(#${id}-metal)`} />
          <Circle cx={c} cy={c} r={c * 0.64} fill="none" stroke={t.dark} strokeOpacity={0.35} strokeWidth={1.5} />
          <Circle cx={c} cy={c} r={c * 0.62} fill="none" stroke={t.light} strokeOpacity={0.35} strokeWidth={1} />
          <SvgText
            fill={t.ink}
            fillOpacity={0.85}
            fontSize={fontSize}
            fontFamily="Nunito-ExtraBold"
            letterSpacing={letterSpacing}
          >
            <TextPath href={`#${id}-ring`} startOffset="0%">
              {ring}
            </TextPath>
          </SvgText>
        </Svg>
        <View style={styles.center} pointerEvents="none">
          {loading ? <ActivityIndicator color={t.ink} /> : children}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  halo: { alignItems: 'center', justifyContent: 'center' },
  shadow: {
    shadowColor: '#06283F',
    shadowOpacity: 0.3,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  center: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', gap: 4 },
});

export const TableDisc = memo(TableDiscBase);
