import React, { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';

import { colors, radii, shadows, spacing } from '../../../theme';
import { Button } from '../Button';
import { AppText } from '../Text';
import {
  dialogDismissed,
  dialogForHost,
  dismissDialog,
  newDialogHostId,
  pressDialogButton,
  registerDialogHost,
  subscribeDialogs,
  type DialogButton,
} from './dialogStore';

/** Actions on top (the first one filled), cancel last and quiet — thumb order. */
function ordered(buttons: DialogButton[]) {
  const indexed = buttons.map((button, index) => ({ button, index }));
  return [
    ...indexed.filter(({ button }) => button.style !== 'cancel'),
    ...indexed.filter(({ button }) => button.style === 'cancel'),
  ];
}

/**
 * Draws showDialog()'s dialogs over everything. Mounted at the app root and
 * in every native modal screen (RootNavigator's withDialogs); only the newest
 * mounted host draws, see dialogStore.
 */
export function DialogHost() {
  const [hostId] = useState(newDialogHostId);
  useEffect(() => registerDialogHost(hostId), [hostId]);
  const dialog = useSyncExternalStore(
    subscribeDialogs,
    useCallback(() => dialogForHost(hostId), [hostId]),
  );

  return (
    <Modal
      visible={dialog !== null}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={dismissDialog}
      onDismiss={dialogDismissed}>
      <View style={styles.fill}>
        <Pressable accessibilityRole="none" style={StyleSheet.absoluteFill} onPress={dismissDialog} />
        {dialog ? (
          <Animated.View
            key={dialog.id}
            entering={ZoomIn.duration(180)}
            accessibilityRole="alert"
            accessibilityViewIsModal
            style={styles.card}>
            <Animated.View entering={FadeIn.duration(180)} style={styles.copy}>
              <AppText variant="h2" align="center">
                {dialog.title}
              </AppText>
              {dialog.message ? (
                <AppText variant="body" color="textMuted" align="center">
                  {dialog.message}
                </AppText>
              ) : null}
            </Animated.View>

            <View style={styles.actions}>
              {ordered(dialog.buttons).map(({ button, index }, position) => (
                <Button
                  key={index}
                  label={button.text}
                  size="md"
                  variant={button.style === 'cancel' ? 'ghost' : position === 0 ? 'primary' : 'outline'}
                  style={button.style === 'destructive' ? styles.destructive : undefined}
                  onPress={() => pressDialogButton(index)}
                />
              ))}
            </View>
          </Animated.View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.xxl,
    backgroundColor: colors.overlay,
  },
  card: {
    padding: spacing.xxl,
    gap: spacing.xl,
    borderRadius: radii.xxl,
    backgroundColor: colors.surface,
    ...shadows.card,
  },
  copy: { gap: spacing.sm },
  actions: { gap: spacing.sm },
  destructive: { backgroundColor: colors.danger, borderColor: colors.danger },
});
