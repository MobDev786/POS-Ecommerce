import React, { memo, useCallback, useState } from 'react';
import { Image, Platform, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import {
  Armchair,
  Bike,
  BookOpen,
  Briefcase,
  Car,
  Coffee,
  Dumbbell,
  Flower2,
  Footprints,
  Gem,
  Gift,
  Hammer,
  Headphones,
  Heart,
  HeartPulse,
  Lamp,
  Leaf,
  PawPrint,
  Pill,
  Plane,
  Recycle,
  Scissors,
  Shirt,
  ShoppingBag,
  ShoppingBasket,
  Sparkles,
  Sprout,
  Store,
  Tent,
  Ticket,
  ToyBrick,
  Trophy,
  UtensilsCrossed,
  Wine,
  type LucideIcon,
} from 'lucide-react-native';

import { Skeleton } from '../../../components/ui';
import type { CategoryFallback, CategoryGlyph } from '../categoryArt';

export const CATEGORY_TILE_SIZE = 72;
const TILE_RADIUS = 24;
const FADE_MS = 300;

const GLYPHS: Record<CategoryGlyph, LucideIcon> = {
  Heart,
  Scissors,
  Sparkles,
  Bike,
  Coffee,
  Leaf,
  Headphones,
  Shirt,
  Flower2,
  Footprints,
  Armchair,
  Gift,
  ShoppingBasket,
  Pill,
  HeartPulse,
  Lamp,
  Gem,
  Wine,
  PawPrint,
  UtensilsCrossed,
  Recycle,
  Trophy,
  Ticket,
  Tent,
  Dumbbell,
  Hammer,
  Plane,
  ToyBrick,
  BookOpen,
  Car,
  Sprout,
  Briefcase,
  ShoppingBag,
  Store,
};

/** A diagonal gradient filling its parent. Ids are per tile: one svg each. */
function Wash({ id, stops }: { id: string; stops: readonly { color: string; opacity: number; at: number }[] }) {
  return (
    <Svg style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          {stops.map(stop => (
            <Stop key={stop.at} offset={stop.at} stopColor={stop.color} stopOpacity={stop.opacity} />
          ))}
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}

/** The gradient tile with a white glyph: the last resort. */
function IconTile({ id, fallback }: { id: string; fallback: CategoryFallback }) {
  const Glyph = GLYPHS[fallback.icon];
  return (
    <View style={styles.fill}>
      <Wash
        id={`icon-${id}`}
        stops={[
          { color: fallback.from, opacity: 1, at: 0 },
          { color: fallback.to, opacity: 1, at: 1 },
        ]}
      />
      <View style={styles.center}>
        <Glyph size={38} color="#ffffff" strokeWidth={1.8} />
      </View>
    </View>
  );
}

/** A 3D picture on a soft wash; the icon tile if the picture fails. */
function RenderTile({ id, fallback, render }: { id: string; fallback: CategoryFallback; render: ImageSourcePropType }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return <IconTile id={id} fallback={fallback} />;
  }
  return (
    <View style={styles.fill}>
      <Wash
        id={`render-${id}`}
        stops={[
          { color: '#ffffff', opacity: 1, at: 0 },
          { color: fallback.from, opacity: 0.4, at: 0.5 },
          { color: fallback.to, opacity: 0.33, at: 1 },
        ]}
      />
      <View style={styles.center}>
        <Image source={render} style={styles.render} resizeMode="contain" onError={() => setFailed(true)} />
      </View>
    </View>
  );
}

/** Light at the top, darker at the foot: keeps photos of any brightness even. */
function PhotoOverlay({ id }: { id: string }) {
  return (
    <View style={[StyleSheet.absoluteFill, styles.overlay]} pointerEvents="none">
      <Svg style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={`shade-${id}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#ffffff" stopOpacity={0.2} />
            <Stop offset="0.5" stopColor="#ffffff" stopOpacity={0} />
            <Stop offset="1" stopColor="#000000" stopOpacity={0.25} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#shade-${id})`} />
      </Svg>
    </View>
  );
}

/** The photograph: a shimmer until it decodes, then a fade in; the fallback if it fails. */
function PhotoTile({ id, photo, fallback }: { id: string; photo: ImageSourcePropType; fallback: CategoryFallback }) {
  const [state, setState] = useState<'loading' | 'loaded' | 'failed'>('loading');
  const opacity = useSharedValue(0);
  const fadeIn = useAnimatedStyle(() => ({ opacity: opacity.value }));

  const onLoad = useCallback(() => {
    setState('loaded');
    opacity.value = withTiming(1, { duration: FADE_MS });
  }, [opacity]);

  if (state === 'failed') {
    return <FallbackTile id={id} fallback={fallback} />;
  }
  return (
    <View style={styles.fill}>
      {state === 'loading' ? (
        <Skeleton width={CATEGORY_TILE_SIZE} height={CATEGORY_TILE_SIZE} radius={TILE_RADIUS} style={styles.shimmer} />
      ) : null}
      <Animated.View style={[styles.fill, fadeIn]}>
        <Image source={photo} style={styles.photo} resizeMode="cover" onLoad={onLoad} onError={() => setState('failed')} />
        <PhotoOverlay id={id} />
      </Animated.View>
    </View>
  );
}

function FallbackTile({ id, fallback }: { id: string; fallback: CategoryFallback }) {
  return fallback.render ? (
    <RenderTile id={id} fallback={fallback} render={fallback.render} />
  ) : (
    <IconTile id={id} fallback={fallback} />
  );
}

export type CategoryTileProps = {
  /** Unique per tile: names its gradients. */
  id: string;
  photo?: ImageSourcePropType;
  fallback: CategoryFallback;
};

/** A business type's 72×72 tile: its photograph, or its 3D / icon fallback. */
function CategoryTileBase({ id, photo, fallback }: CategoryTileProps) {
  return (
    <View style={styles.host}>
      <View style={styles.tile}>
        {photo ? <PhotoTile id={id} photo={photo} fallback={fallback} /> : <FallbackTile id={id} fallback={fallback} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // The tile clips its picture, and a clipping view casts no shadow on iOS,
  // so the lift lives on a host view around it.
  host: {
    width: CATEGORY_TILE_SIZE,
    height: CATEGORY_TILE_SIZE,
    borderRadius: TILE_RADIUS,
    backgroundColor: '#F5F5F2',
    ...Platform.select({
      ios: { shadowColor: '#05314a', shadowOffset: { width: 0, height: 4 }, shadowRadius: 10, shadowOpacity: 0.12 },
      default: { elevation: 3, shadowColor: '#05314a' },
    }),
  },
  tile: {
    flex: 1,
    borderRadius: TILE_RADIUS,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#ffffff',
    backgroundColor: '#F5F5F2',
  },
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  center: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  shimmer: { position: 'absolute', top: 0, left: 0 },
  photo: { width: '100%', height: '100%' },
  overlay: { opacity: 0.7 },
  render: {
    width: '74%',
    height: '74%',
    // iOS shades the picture's own outline; Android has no shadow for an image.
    shadowColor: '#05314a',
    shadowOffset: { width: 0, height: 3 },
    shadowRadius: 4,
    shadowOpacity: 0.18,
  },
});

export const CategoryTile = memo(CategoryTileBase);
