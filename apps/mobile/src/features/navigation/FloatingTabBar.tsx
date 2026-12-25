import { useEffect, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { useTabTrigger } from 'expo-router/ui';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '@/features/ui/Icon';
import { radius, scale, shadows, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { BAR_HEIGHT, tabBarBottom } from './barMetrics';
import type { SectionTab } from './tabs';

const SIDE = 14;
const TILE_WIDTH = Math.round(88 * scale);
const ICON_SIZE = 22;
/** iOS 26 and later. Every other phone keeps the white bar. */
const IS_GLASS = isLiquidGlassAvailable() && isGlassEffectAPIAvailable();
/** Lets the glass show through the selected item's pill: 12% of ink. */
const GLASS_PILL_ALPHA = '1F';
/** 25% of white in the glass: over a dark card the labels would be too faint without it. */
const GLASS_TINT_ALPHA = '40';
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

function TabButton({ tab, badge = 0 }: { tab: SectionTab; badge?: number }) {
  const c = useColors();
  // Pressing emits `tabPress`, which the tab's own stack answers by popping to its first screen.
  const { triggerProps } = useTabTrigger({ name: tab.name });
  const isSelected = triggerProps.isFocused;
  // On glass every label is ink: `muted` is not readable over whatever scrolls behind.
  const color = tab.isTile ? c.onInk : isSelected || IS_GLASS ? c.ink : c.muted;

  return (
    <Pressable
      onPress={triggerProps.onPress}
      onLongPress={triggerProps.onLongPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: isSelected }}
      accessibilityLabel={badge > 0 ? `${tab.label}, ${badge} items` : tab.label}
      style={({ pressed }) => [
        tab.isTile ? [styles.tile, { backgroundColor: c.ink }] : styles.item,
        !tab.isTile &&
          isSelected && { backgroundColor: IS_GLASS ? `${c.ink}${GLASS_PILL_ALPHA}` : c.raised },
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
 * The drawn tab bar: a white bar floating over the screen, and the section's
 * main action in a navy tile beside it. It moves nowhere and animates nothing.
 * It goes while the keyboard is open, so it never covers what is being typed.
 */
export function FloatingTabBar({ tabs, badges = {} }: FloatingTabBarProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const isKeyboardOpen = useIsKeyboardOpen();
  if (isKeyboardOpen) return null;
  const tile = tabs.find((tab) => tab.isTile);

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
      <View style={[styles.pill, !IS_GLASS && { backgroundColor: c.page, borderColor: c.line }]}>
        {IS_GLASS ? (
          <GlassView
            style={[StyleSheet.absoluteFill, styles.glass]}
            colorScheme="light"
            tintColor={`${c.page}${GLASS_TINT_ALPHA}`}
          />
        ) : null}
        {tabs
          .filter((tab) => !tab.isTile)
          .map((tab) => (
            <TabButton key={tab.name} tab={tab} badge={badges[tab.name]} />
          ))}
      </View>
      {tile ? <TabButton tab={tile} badge={badges[tile.name]} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', flexDirection: 'row', gap: 8, pointerEvents: 'box-none' },
  pill: {
    flex: 1,
    flexDirection: 'row',
    minHeight: BAR_HEIGHT,
    padding: 4,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: radius.bar,
    boxShadow: shadows.tabBar,
  },
  glass: { borderRadius: radius.bar, pointerEvents: 'none' },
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
