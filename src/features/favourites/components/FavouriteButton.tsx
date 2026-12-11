import React, { useCallback } from 'react';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { IconButton } from '../../../components/ui';
import { t } from '../../../i18n/setup';
import { colors } from '../../../theme';
import { favouriteId, type FavouriteEntry } from '../favouritesSlice';
import { useFavourites } from '../useFavourites';

export type FavouriteButtonProps = { entry: FavouriteEntry };

/** The round heart over a store's or brand's photo: fills red when saved, with a small pop. */
export function FavouriteButton({ entry }: FavouriteButtonProps) {
  const { isFavourite, toggle } = useFavourites();
  const saved = isFavourite(entry.type, favouriteId(entry));
  const reduceMotion = useReducedMotion();
  const pop = useSharedValue(1);

  const onPress = useCallback(() => {
    if (!saved && !reduceMotion) {
      pop.value = withSequence(withTiming(1.2, { duration: 110 }), withSpring(1, { damping: 8, stiffness: 240 }));
    }
    toggle(entry);
  }, [saved, reduceMotion, pop, toggle, entry]);

  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));

  return (
    <Animated.View style={popStyle}>
      <IconButton
        name="heart"
        filled={saved}
        selected={saved}
        color={saved ? colors.danger : colors.text}
        accessibilityLabel={saved ? t('market.removeFavourite') : t('market.saveFavourite')}
        onPress={onPress}
      />
    </Animated.View>
  );
}
