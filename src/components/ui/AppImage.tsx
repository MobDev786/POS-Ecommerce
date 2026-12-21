import React, { memo, useCallback, useEffect, useState } from 'react';
import { Image, StyleSheet, View, ViewStyle, type LayoutChangeEvent } from 'react-native';
import FastImage, { type ResizeMode, type Source } from 'react-native-fast-image';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { colors, shadows } from '../../theme';
import { showsBrandFallback } from './appImageSource';

const MARK = require('../../assets/images/logo-mark.png');
/** The wordmark artwork's proportions (630 × 457). */
const MARK_ASPECT = 630 / 457;
/** The badge's side, as a share of the image's shorter side. */
const BADGE_SHARE = 0.55;

export type AppImageProps = {
  source: Source | number;
  style?: ViewStyle | ViewStyle[];
  resizeMode?: ResizeMode;
};

/**
 * Stands in for a missing picture, as the web storefront does: the Buzztill
 * wordmark on a white rounded badge, over a soft peach wash. Sized from the
 * image's own box, so it suits a wide card and a small circle alike.
 */
function BrandFallback() {
  const [side, setSide] = useState(0);
  const measure = useCallback(
    ({ nativeEvent }: LayoutChangeEvent) =>
      setSide(Math.round(Math.min(nativeEvent.layout.width, nativeEvent.layout.height) * BADGE_SHARE)),
    [],
  );

  return (
    <View style={styles.fill} onLayout={measure}>
      <Svg style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="wash" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={colors.accentSoft} />
            <Stop offset="1" stopColor={colors.accentSurface} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#wash)" />
      </Svg>
      {side > 0 ? (
        <View style={[styles.badge, { width: side, height: side, borderRadius: side * 0.24 }]}>
          <Image
            source={MARK}
            style={{ width: side * 0.68, height: (side * 0.68) / MARK_ASPECT }}
            resizeMode="contain"
          />
        </View>
      ) : null}
    </View>
  );
}

/**
 * All remote imagery goes through FastImage: it caches to disk, so scrolling
 * back up a feed never re-downloads, and decoding happens off the JS thread.
 *
 * Where the API sent no picture, or it fails to load, the Buzztill logo
 * stands in (BrandFallback).
 */
function AppImageBase({ source, style, resizeMode = 'cover' }: AppImageProps) {
  const uri = typeof source === 'number' ? undefined : source.uri;
  const [failed, setFailed] = useState(false);
  // A recycled cell gets a new picture: give it its own chance to load.
  useEffect(() => setFailed(false), [uri]);

  return (
    <View style={[styles.placeholder, style]}>
      {showsBrandFallback(source, failed) ? (
        <BrandFallback />
      ) : (
        <FastImage
          source={source as Source}
          style={StyleSheet.absoluteFill}
          resizeMode={resizeMode}
          onError={() => setFailed(true)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  placeholder: { backgroundColor: colors.surfaceMuted, overflow: 'hidden' },
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.card,
  },
});

export const AppImage = memo(AppImageBase);
