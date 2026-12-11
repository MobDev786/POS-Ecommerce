import React, { useCallback, useEffect, useRef, type ComponentRef, type RefObject } from 'react';
import {
  Keyboard,
  ScrollView,
  TextInput,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewProps,
} from 'react-native';
import { spacing } from '../../theme';

/** Room left under the focused field, so its hint or error shows too. */
const BELOW_FIELD = spacing.xxl;

/**
 * How far to scroll so a field ending at `fieldBottom` (window y) clears the
 * visible bottom of a scroll view ending at `viewBottom`, leaving `room`.
 */
export const scrollNeeded = (fieldBottom: number, viewBottom: number, room: number) =>
  Math.max(0, fieldBottom + room - viewBottom);

/**
 * A form's ScrollView, for use inside a KeyboardAvoider: when the keyboard
 * opens, the focused field is scrolled up until it and the line under it
 * (hint, error) are clear of whatever is pinned below the list.
 */
export type FormScrollViewProps = ScrollViewProps & {
  /** For a screen that scrolls itself, e.g. to a section that just appeared. */
  scrollRef?: RefObject<ComponentRef<typeof ScrollView> | null>;
};

export function FormScrollView({ onScroll, scrollRef, children, ...props }: FormScrollViewProps) {
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const offset = useRef(0);

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      offset.current = event.nativeEvent.contentOffset.y;
      onScroll?.(event);
    },
    [onScroll],
  );

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const reveal = () => {
      // After the KeyboardAvoider has shrunk this view.
      timer = setTimeout(() => {
        const field = TextInput.State.currentlyFocusedInput() as ComponentRef<typeof TextInput> | null;
        const scroll = ref.current;
        if (!field || !scroll) {
          return;
        }
        scroll.measureInWindow((_sx: number, sy: number, _sw: number, sh: number) => {
          field.measureInWindow((_fx: number, fy: number, _fw: number, fh: number) => {
            const by = scrollNeeded(fy + fh, sy + sh, BELOW_FIELD);
            if (by > 0) {
              ref.current?.scrollTo({ y: offset.current + by, animated: true });
            }
          });
        });
      }, 200);
    };
    const subscription = Keyboard.addListener('keyboardDidShow', reveal);
    return () => {
      subscription.remove();
      clearTimeout(timer);
    };
  }, []);

  return (
    <ScrollView
      ref={node => {
        ref.current = node;
        if (scrollRef) {
          scrollRef.current = node;
        }
      }}
      keyboardShouldPersistTaps="handled"
      scrollEventThrottle={16}
      {...props}
      onScroll={handleScroll}>
      {children}
    </ScrollView>
  );
}
