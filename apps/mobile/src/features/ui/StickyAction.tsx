import { useEffect, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { standardEase, useReduceMotion } from '@/lib/motion';
import { pageEdge, shadows, stackFromScale, textStyles } from '@/lib/theme';
import { useColors, useScheme } from '@/lib/useColors';
import { useKeyboardInset } from '@/lib/useKeyboardInset';

interface FooterProps {
  /** The one main `Button`. */
  children: ReactNode;
  /** The price beside the button, when the page's own price has scrolled away. */
  price?: string;
  /** Small print under the price: "per month". */
  note?: string;
  /** A second button, before the main one: only as wide as its words. */
  secondary?: ReactNode;
  /** The page has already been lifted over an iPhone's keyboard, so the home bar needs no room. */
  isLifted?: boolean;
  /** The bar's own height, on each layout. It grows when the button's label wraps. */
  onHeight?: (height: number) => void;
}

export interface StickyActionProps extends FooterProps {
  /**
   * Left out: a footer that is always there, below the ScrollView in a column.
   * Given: a bar over the page that slides in when true, as on Property once
   * the main button has scrolled off. It covers the end of the page, so leave
   * 72 plus the larger of 24 and the bottom inset + 16 free under the content,
   * then whatever `onHeight` says.
   */
  isShown?: boolean;
}

const SLIDE_MS = 250;
const FADE_MS = 200;
/** Further than the bar is ever tall, so none of it is left on screen. */
const AWAY = 240;

/**
 * The main action pinned to the bottom (SPEC 4.4, 6). For screens without a tab
 * bar: it pads for the phone's own bar. It rides up on Android's keyboard.
 */
export function StickyAction({ isShown, ...footer }: StickyActionProps) {
  return isShown === undefined ? (
    <Footer {...footer} />
  ) : (
    <SlidingBar isShown={isShown} {...footer} />
  );
}

function Footer({
  children,
  price,
  note,
  secondary,
  isLifted,
  onHeight,
  minBottom = 32,
}: FooterProps & { minBottom?: number }) {
  const c = useColors();
  const isDark = useScheme() === 'dark';
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardInset();
  const { fontScale } = useWindowDimensions();
  // Large text would leave the button beside a price or another button only a sliver.
  const isStacked = Boolean(price || note || secondary) && fontScale > stackFromScale;
  const action = isStacked ? null : styles.action;
  return (
    <View
      onLayout={onHeight ? (event) => onHeight(event.nativeEvent.layout.height) : undefined}
      style={[
        styles.bar,
        isStacked && styles.stacked,
        {
          backgroundColor: c.page,
          // A shadow does not show on dark cards, so there a line parts the bar from them.
          boxShadow: isDark ? `0 -1px 0 ${c.line}` : shadows.stickyAction,
          marginBottom: keyboard,
          paddingBottom: keyboard > 0 || isLifted ? 16 : Math.max(minBottom, insets.bottom + 16),
          paddingLeft: pageEdge + insets.left,
          paddingRight: pageEdge + insets.right,
        },
      ]}
    >
      {price || note ? (
        <View style={styles.price}>
          {price ? <Text style={[textStyles.price, { color: c.ink }]}>{price}</Text> : null}
          {note ? <Text style={[textStyles.caption, { color: c.muted }]}>{note}</Text> : null}
        </View>
      ) : null}
      {secondary ? <View style={styles.secondary}>{secondary}</View> : null}
      <View style={action}>{children}</View>
    </View>
  );
}

function SlidingBar({ isShown, ...footer }: FooterProps & { isShown: boolean }) {
  const isReduced = useReduceMotion();
  const [progress] = useState(() => new Animated.Value(isShown ? 1 : 0));

  useEffect(() => {
    const move = Animated.timing(progress, {
      toValue: isShown ? 1 : 0,
      duration: isReduced ? FADE_MS : SLIDE_MS,
      easing: standardEase,
      useNativeDriver: true,
    });
    move.start();
    return () => move.stop();
  }, [progress, isShown, isReduced]);

  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [AWAY, 0] });
  return (
    <Animated.View
      style={[
        styles.over,
        { pointerEvents: isShown ? 'auto' : 'none' },
        isReduced ? { opacity: progress } : { transform: [{ translateY }] },
      ]}
      // Off screen, its button must not be reachable by a screen reader either.
      accessibilityElementsHidden={!isShown}
      importantForAccessibility={isShown ? 'auto' : 'no-hide-descendants'}
    >
      <Footer {...footer} minBottom={24} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 12,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderCurve: 'continuous',
  },
  stacked: { flexDirection: 'column', alignItems: 'stretch' },
  price: { flexShrink: 1 },
  secondary: { flexShrink: 0 },
  action: { flex: 1 },
  over: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});
