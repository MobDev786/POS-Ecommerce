import React, { memo, useEffect, useState } from 'react';
import { Image, StyleSheet, View, ViewStyle } from 'react-native';
import FastImage, { type ResizeMode, type Source } from 'react-native-fast-image';
import { colors } from '../../theme';
import { showsBrandFallback } from './appImageSource';

const MARK = require('../../assets/images/logo-mark.png');
/** The wordmark artwork's proportions (630 × 457). */
const MARK_ASPECT = 630 / 457;

export type AppImageProps = {
  source: Source | number;
  style?: ViewStyle | ViewStyle[];
  resizeMode?: ResizeMode;
};

/**
 * All remote imagery goes through FastImage: it caches to disk, so scrolling
 * back up a feed never re-downloads, and decoding happens off the JS thread.
 *
 * Where the API sent no picture, or it fails to load, the Buzztill logo
 * stands in, centred on the muted ground.
 */
function AppImageBase({ source, style, resizeMode = 'cover' }: AppImageProps) {
  const uri = typeof source === 'number' ? undefined : source.uri;
  const [failed, setFailed] = useState(false);
  // A recycled cell gets a new picture: give it its own chance to load.
  useEffect(() => setFailed(false), [uri]);

  return (
    <View style={[styles.placeholder, style]}>
      {showsBrandFallback(source, failed) ? (
        <View style={styles.fallback}>
          <Image source={MARK} style={styles.mark} resizeMode="contain" />
        </View>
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
  fallback: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  // Half the tile's width, so it reads as a stamp, not a picture.
  mark: { width: '50%', aspectRatio: MARK_ASPECT, opacity: 0.85 },
});

export const AppImage = memo(AppImageBase);
