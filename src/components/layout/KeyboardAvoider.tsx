import React, { memo, useEffect, useRef, useState, type ComponentRef, type PropsWithChildren } from 'react';
import { Keyboard, LayoutAnimation, StyleSheet, View, type KeyboardEvent, type ViewStyle } from 'react-native';

/** How much of a view, whose bottom edge is at `viewBottom`, the keyboard covers. */
export const keyboardOverlap = (viewBottom: number, keyboardTop: number) => Math.max(0, viewBottom - keyboardTop);

export type KeyboardAvoiderProps = PropsWithChildren<{ style?: ViewStyle }>;

/**
 * Lifts its content above the keyboard: wrap a form's ScrollView and its
 * pinned footer in it, and both stay reachable while typing.
 *
 * With edge-to-edge on (Android 15+, and this app), the window no longer
 * shrinks for the keyboard, so `adjustResize` does nothing and the stock
 * KeyboardAvoidingView measures from its parent rather than the window. This
 * measures itself in the window when the keyboard moves and pads its bottom by
 * exactly what the keyboard covers. A ScrollView inside then keeps the focused
 * field in view as it shrinks.
 */
function KeyboardAvoiderBase({ children, style }: KeyboardAvoiderProps) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [inset, setInset] = useState(0);

  useEffect(() => {
    const update = (event: KeyboardEvent | null) => {
      const keyboardTop = event?.endCoordinates.screenY;
      const apply = (value: number) => {
        LayoutAnimation.configureNext(LayoutAnimation.create(150, 'easeInEaseOut', 'scaleY'));
        setInset(value);
      };
      if (keyboardTop == null) {
        apply(0);
        return;
      }
      ref.current?.measureInWindow((_x: number, y: number, _width: number, height: number) => {
        // Measured with the current padding in place; the view's own bottom
        // edge does not move with it, so the overlap is still the full one.
        apply(keyboardOverlap(y + height, keyboardTop));
      });
    };

    const subscriptions = [
      Keyboard.addListener('keyboardDidShow', update),
      Keyboard.addListener('keyboardDidChangeFrame', update),
      Keyboard.addListener('keyboardDidHide', () => update(null)),
    ];
    return () => subscriptions.forEach(subscription => subscription.remove());
  }, []);

  return (
    <View ref={ref} style={[styles.flex, style, { paddingBottom: inset }]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});

export const KeyboardAvoider = memo(KeyboardAvoiderBase);
