import React, { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';

import { AppText, Icon, TextField } from '../../../components/ui';
import { t } from '../../../i18n/setup';
import { colors, radii, shadows, spacing } from '../../../theme';
import { ADDRESS_KINDS, kindText, labelIcon, type AddressKind } from '../addressLabels';

export type AddressLabelPickerProps = {
  kind: AddressKind | null;
  otherName: string;
  onKindChange: (kind: AddressKind | null) => void;
  onOtherNameChange: (name: string) => void;
};

/**
 * Home / Work / Apartment / Other as four even tiles in one row; Other opens a
 * field for the place's own name. The section around it carries the title.
 * The chosen tile fills orange, gains a tick and pops a little.
 */
export function AddressLabelPicker({ kind, otherName, onKindChange, onOtherNameChange }: AddressLabelPickerProps) {
  return (
    <View style={styles.wrap}>
      <View accessibilityRole="radiogroup" accessibilityLabel={t('app.addresses.label')} style={styles.options}>
        {ADDRESS_KINDS.map(option => (
          <LabelTile
            key={option}
            option={option}
            selected={option === kind}
            onPress={() => onKindChange(option === kind ? null : option)}
          />
        ))}
      </View>

      {kind === 'other' ? (
        <Animated.View entering={FadeInDown.duration(220)}>
          <TextField
            icon="pin"
            placeholder={t('app.addresses.otherPlaceholder')}
            value={otherName}
            onChangeText={onOtherNameChange}
            autoFocus
          />
        </Animated.View>
      ) : null}
    </View>
  );
}

type LabelTileProps = { option: AddressKind; selected: boolean; onPress: () => void };

function LabelTile({ option, selected, onPress }: LabelTileProps) {
  const reduceMotion = useReducedMotion();
  const pop = useSharedValue(1);

  useEffect(() => {
    if (selected && !reduceMotion) {
      pop.value = withSequence(withTiming(1.06, { duration: 120 }), withSpring(1, { damping: 9, stiffness: 220 }));
    }
  }, [selected, reduceMotion, pop]);

  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));

  return (
    <Animated.View style={[styles.flex, popStyle]}>
      <Pressable
        accessibilityRole="radio"
        accessibilityState={{ selected }}
        accessibilityLabel={kindText(option)}
        onPress={onPress}
        style={({ pressed }) => [styles.option, selected && styles.selected, pressed && styles.pressed]}>
        <View style={[styles.iconBubble, selected && styles.iconBubbleSelected]}>
          <Icon
            name={labelIcon(option)}
            filled={selected}
            size={20}
            color={selected ? colors.textInverse : colors.accentPressed}
          />
        </View>
        <AppText
          variant="captionStrong"
          color={selected ? 'textAccent' : 'text'}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}>
          {kindText(option)}
        </AppText>
        {selected ? (
          <Animated.View entering={ZoomIn.duration(180)} style={styles.tick} pointerEvents="none">
            <Icon name="check" size={11} color={colors.textInverse} />
          </Animated.View>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  flex: { flex: 1 },
  options: { flexDirection: 'row', gap: spacing.sm },
  option: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm + 2,
    paddingHorizontal: spacing.xs,
    borderRadius: radii.lg,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  selected: {
    borderColor: colors.accent,
    backgroundColor: colors.accentSurface,
    ...shadows.subtle,
  },
  pressed: { opacity: 0.85, transform: [{ scale: 0.96 }] },
  iconBubble: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentSurface,
    borderWidth: 1,
    borderColor: colors.accentSoft,
  },
  iconBubbleSelected: { backgroundColor: colors.accent, borderColor: colors.accent },
  tick: {
    position: 'absolute',
    top: -7,
    right: -7,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
    borderWidth: 2,
    borderColor: colors.surface,
  },
});
