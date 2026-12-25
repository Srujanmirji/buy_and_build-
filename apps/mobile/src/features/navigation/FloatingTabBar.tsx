import { useEffect, useState } from 'react';
import { Animated, Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { useTabTrigger } from 'expo-router/ui';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '@/features/ui/Icon';
import { radius, scale, shadows, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { BAR_HEIGHT, tabBarBottom } from './barMetrics';
import type { SectionTab } from './tabs';
import { useBarSlide } from './useBarSlide';

const SIDE = 14;
const GAP = 8;
/** From the bar's edge to its first item: the border and the padding. */
const PILL_BORDER = 1;
const PILL_PADDING = 4;
const TILE_WIDTH = Math.round(88 * scale);
const ICON_SIZE = 22;
/** iOS 26 and later. Every other phone keeps the white bar. */
const IS_GLASS = isLiquidGlassAvailable() && isGlassEffectAPIAvailable();
/** Lets the glass show through the selected item's pill: 8% of ink. */
const GLASS_PILL_ALPHA = '14';
/** 14% of white in the glass: the least that keeps every label at 4.5:1 over navy on the clearest iPhone setting. */
const GLASS_TINT_ALPHA = '24';
/** The drop of glass under a sliding finger bulges over the bar, as it does on Apple's own. */
const LENS_SCALE = 1.18;
/** The bar has no more height or width to give than this. */
const MAX_LABEL_SCALE = 1.3;
const MIN_LABEL_FIT = 0.75;
/** More than this reads as "99+": the badge stays one small shape. */
const BADGE_MAX = 99;

/** iPhone says before the keyboard moves; Android only after. */
function useIsKeyboardOpen(): boolean {
  const [isOpen, setOpen] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const isIos = process.env.EXPO_OS === 'ios';
    const subscriptions = [
      Keyboard.addListener(isIos ? 'keyboardWillShow' : 'keyboardDidShow', () => setOpen(true)),
      Keyboard.addListener(isIos ? 'keyboardWillHide' : 'keyboardDidHide', () => setOpen(false)),
    ];
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, []);
  return isOpen;
}

function pillColor(c: ReturnType<typeof useColors>): string {
  return IS_GLASS ? `${c.ink}${GLASS_PILL_ALPHA}` : c.raised;
}

interface TabButtonProps {
  tab: SectionTab;
  badge?: number;
  /** The place the sliding pill is on, which while a finger slides is not yet the open tab. */
  isUnderPill?: boolean;
  /** Until the bar knows its own width the pill cannot be placed, so the item paints itself. */
  paintsOwnPill?: boolean;
}

function TabButton({ tab, badge = 0, isUnderPill = false, paintsOwnPill = false }: TabButtonProps) {
  const c = useColors();
  // Pressing emits `tabPress`, which the tab's own stack answers by popping to its first screen.
  const { triggerProps } = useTabTrigger({ name: tab.name });
  const isSelected = triggerProps.isFocused;
  // On glass every label is ink: `muted` is not readable over whatever scrolls behind.
  const color = tab.isTile ? c.onInk : isUnderPill || IS_GLASS ? c.ink : c.muted;

  return (
    <Pressable
      onPress={triggerProps.onPress}
      onLongPress={triggerProps.onLongPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: isSelected }}
      accessibilityLabel={badge > 0 ? `${tab.label}, ${badge} items` : tab.label}
      style={({ pressed }) => [
        tab.isTile ? [styles.tile, { backgroundColor: c.ink }] : styles.item,
        paintsOwnPill && isUnderPill && { backgroundColor: pillColor(c) },
        pressed && styles.pressed,
      ]}
    >
      <View>
        <Icon name={tab.icon} size={ICON_SIZE} color={color} />
        {badge > 0 ? (
          <View style={[styles.badge, { backgroundColor: c.ink }]}>
            <Text style={[textStyles.captionStrong, { color: c.onInk }]} maxFontSizeMultiplier={1}>
              {badge > BADGE_MAX ? `${BADGE_MAX}+` : badge}
            </Text>
          </View>
        ) : null}
      </View>
      <Text
        style={[textStyles.tab, styles.label, { color }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={MIN_LABEL_FIT}
        maxFontSizeMultiplier={MAX_LABEL_SCALE}
      >
        {tab.label}
      </Text>
    </Pressable>
  );
}

interface FloatingTabBarProps {
  tabs: readonly SectionTab[];
  /** Counts by tab name; zero draws nothing. */
  badges?: Readonly<Partial<Record<string, number>>>;
}

/**
 * The drawn tab bar: a bar floating over the screen, and the section's main
 * action in a navy tile beside it. Tap a place, or slide a finger along the bar
 * and let go on one. It goes while the keyboard is open, so it never covers what
 * is being typed.
 */
export function FloatingTabBar(props: FloatingTabBarProps) {
  return useIsKeyboardOpen() ? null : <Bar {...props} />;
}

function Bar({ tabs, badges = {} }: FloatingTabBarProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const places = tabs.filter((tab) => !tab.isTile);
  const tile = tabs.find((tab) => tab.isTile);
  const [width, setWidth] = useState(0);
  const cell = (width - 2 * (PILL_BORDER + PILL_PADDING)) / places.length;
  const isMeasured = width > 0;
  const { getTrigger, switchTab } = useTabTrigger({ name: tabs[0]?.name ?? '' });
  const slide = useBarSlide({
    count: places.length,
    cell: isMeasured ? cell : 0,
    left: SIDE + insets.left + PILL_BORDER + PILL_PADDING,
    selected: places.findIndex((tab) => getTrigger(tab.name)?.isFocused),
    onPick: (index) => {
      const place = places[index];
      // Unlike a tap, sliding back to the open tab leaves its page as it is.
      if (place && !getTrigger(place.name)?.isFocused) switchTab(place.name, {});
    },
  });
  const isLens = IS_GLASS && slide.isSliding;
  const at = [styles.slider, { width: cell, transform: [{ translateX: slide.x }] }];

  return (
    <View
      // VoiceOver counts "tab, 2 of 5" only inside a `tabbar`; TalkBack knows `tablist`.
      accessibilityRole={process.env.EXPO_OS === 'ios' ? 'tabbar' : 'tablist'}
      style={[
        styles.bar,
        {
          bottom: tabBarBottom(insets.bottom, process.env.EXPO_OS),
          left: SIDE + insets.left,
          right: SIDE + insets.right,
        },
      ]}
    >
      <View
        {...slide.handlers}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        style={[styles.pill, !IS_GLASS && { backgroundColor: c.page, borderColor: c.line }]}
      >
        {IS_GLASS ? (
          <GlassView
            style={[StyleSheet.absoluteFill, styles.glass]}
            colorScheme="light"
            tintColor={`${c.page}${GLASS_TINT_ALPHA}`}
          />
        ) : null}
        {isMeasured && slide.index >= 0 && !isLens ? (
          <Animated.View style={[at, { backgroundColor: pillColor(c) }]} />
        ) : null}
        {/* Under the labels: over them it bends the names past reading. Mounted only while sliding, as iOS draws no glass at opacity 0. */}
        {isLens ? (
          <Animated.View style={at}>
            <Animated.View
              style={[
                StyleSheet.absoluteFill,
                {
                  transform: [
                    {
                      scale: slide.lift.interpolate({
                        inputRange: [0, 1],
                        outputRange: [1, LENS_SCALE],
                      }),
                    },
                  ],
                },
              ]}
            >
              <GlassView
                style={[StyleSheet.absoluteFill, styles.lens]}
                glassEffectStyle="clear"
                colorScheme="light"
              />
            </Animated.View>
          </Animated.View>
        ) : null}
        {places.map((tab, index) => (
          <TabButton
            key={tab.name}
            tab={tab}
            badge={badges[tab.name]}
            isUnderPill={index === slide.index}
            paintsOwnPill={!isMeasured}
          />
        ))}
      </View>
      {tile ? <TabButton tab={tile} badge={badges[tile.name]} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', flexDirection: 'row', gap: GAP, pointerEvents: 'box-none' },
  pill: {
    flex: 1,
    flexDirection: 'row',
    minHeight: BAR_HEIGHT,
    padding: PILL_PADDING,
    borderWidth: PILL_BORDER,
    borderColor: 'transparent',
    borderRadius: radius.bar,
    boxShadow: shadows.tabBar,
  },
  glass: { borderRadius: radius.bar, pointerEvents: 'none' },
  slider: {
    position: 'absolute',
    top: PILL_PADDING,
    bottom: PILL_PADDING,
    left: PILL_PADDING,
    borderRadius: radius.tile,
    pointerEvents: 'none',
  },
  lens: { borderRadius: radius.pill },
  // Centred, because iOS keeps the old box when the phone's text size changes while the app is open.
  label: { textAlign: 'center' },
  item: {
    flex: 1,
    minWidth: 0,
    minHeight: 56,
    paddingHorizontal: 2,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderRadius: radius.tile,
  },
  tile: {
    width: TILE_WIDTH,
    minHeight: BAR_HEIGHT,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderRadius: radius.bar,
    boxShadow: shadows.tabTile,
  },
  badge: {
    position: 'absolute',
    top: -6,
    left: 14,
    minWidth: 18,
    paddingHorizontal: 4,
    borderRadius: radius.pill,
    alignItems: 'center',
  },
  pressed: { opacity: 0.75 },
});
