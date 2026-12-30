import type { ReactNode } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HeaderStatusBar } from '@/features/ui/HeaderStatusBar';
import { Icon } from '@/features/ui/Icon';
import { displayMaxScale, minTouch, pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface ScreenHeaderProps {
  /** Left button. Leave out on a tab's first screen. */
  leading?: 'back' | 'close';
  /** What that button does. By default it goes back, or Home when nothing is behind this screen. */
  onLeading?: () => void;
  /** At the end of the title's row: a `HeaderButton`, a `TextLink isOnHeader`, or a word. */
  right?: ReactNode;
  title?: string;
  /** The large title of a tab's own page: "Saved". */
  isLargeTitle?: boolean;
  subtitle?: string;
  /** On the section's pale tint, for a result still to come. The words under it then use `ink`. */
  isPale?: boolean;
  /** True when the header stays put above the scroll view instead of scrolling inside it. */
  isPinned?: boolean;
  /** Under the title, on the section's colour: a search field, a segmented switch, filter pills. The foot is then rounded. */
  children?: ReactNode;
  /** On a white strip under the bar: `StepProgress`. */
  below?: ReactNode;
}

const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
/** How far the colour reaches above an iPhone's scroll view, so that pulling it down shows no white. */
const BOUNCE = 600;

/** An icon button on the bar: Save, Share, a menu. */
export function HeaderButton({
  icon,
  label,
  isPale = false,
  color,
  onPress,
}: {
  icon: React.ComponentProps<typeof Icon>['name'];
  label: string;
  isPale?: boolean;
  /** Where it stands on neither the header's colour nor a pale one. */
  color?: ColorValue;
  onPress: () => void;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <Icon name={icon} size={23} color={color ?? (isPale ? c.ink : c.onHeader)} />
    </Pressable>
  );
}

/**
 * The bar at the top of a screen without a hero photo: Back, the title, and one
 * thing at the end, on the section's colour (white outside the three). It pads
 * itself for the status bar and the sides, so its parent must not. Set
 * `headerShown: false` on the screen. Inside a ScrollView, that needs
 * `contentInsetAdjustmentBehavior="automatic"`; above one, pass `isPinned`.
 */
export function ScreenHeader({
  leading,
  onLeading = goBack,
  right,
  title,
  isLargeTitle = false,
  subtitle,
  isPale = false,
  isPinned = false,
  children,
  below,
}: ScreenHeaderProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  // iPhone already insets a scroll view below the status bar, so there the colour has to reach up over it.
  const isInset = process.env.EXPO_OS === 'ios' && !isPinned;
  const bleed = isInset ? insets.top + BOUNCE : 0;
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };

  return (
    <View>
      <HeaderStatusBar isPale={isPale} />
      <View
        style={[
          {
            backgroundColor: isPale ? c.tint : c.header,
            marginTop: -bleed,
            paddingTop: bleed + (isInset ? 0 : insets.top) + 8,
            paddingBottom: children ? 16 : 8,
          },
          sides,
          children && !below ? styles.rounded : null,
        ]}
      >
        {leading || title || right ? (
          <View style={styles.row}>
            {leading ? (
              <View style={styles.leading}>
                <HeaderButton
                  icon={leading === 'back' ? 'chevronLeft' : 'close'}
                  label={leading === 'back' ? 'Back' : 'Close'}
                  isPale={isPale}
                  onPress={onLeading}
                />
              </View>
            ) : null}
            <View style={styles.words}>
              {title ? (
                <Text
                  style={[
                    isLargeTitle ? textStyles.display : textStyles.pageTitle,
                    { color: isPale ? c.ink : c.onHeader },
                  ]}
                  accessibilityRole="header"
                  maxFontSizeMultiplier={displayMaxScale}
                >
                  {title}
                </Text>
              ) : null}
              {subtitle ? (
                <Text style={[textStyles.note, { color: isPale ? c.ink : c.onHeader }]}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
            {right}
          </View>
        ) : null}
        {children ? (
          <View style={[styles.under, !(leading || title || right) && styles.first]}>
            {children}
          </View>
        ) : null}
      </View>
      {below ? (
        <View style={[styles.below, sides, { backgroundColor: c.page }]}>{below}</View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: minTouch, flexDirection: 'row', alignItems: 'center', gap: 4 },
  // Pulled out so the arrow, not the space around it, lines up with what is under it.
  leading: { marginLeft: -12 },
  words: { flex: 1, minWidth: 0, gap: 1 },
  button: { width: minTouch, height: minTouch, alignItems: 'center', justifyContent: 'center' },
  under: { marginTop: 8, gap: 12 },
  first: { marginTop: 4 },
  rounded: {
    borderBottomLeftRadius: radius.sheet,
    borderBottomRightRadius: radius.sheet,
    borderCurve: 'continuous',
  },
  below: {
    paddingTop: 10,
    paddingBottom: 14,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
    borderCurve: 'continuous',
  },
  pressed: { opacity: 0.6 },
});
