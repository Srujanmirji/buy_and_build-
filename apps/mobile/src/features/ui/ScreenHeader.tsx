import type { ReactNode } from 'react';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { displayMaxScale, pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface ScreenHeaderProps {
  /** Left button. Leave out on a tab's first screen. */
  leading?: 'back' | 'close';
  /** What that button does. By default it goes back, or Home when nothing is behind this screen. */
  onLeading?: () => void;
  /** Right side: a plain `RoundIconButton`, a `TextLink`, or a word. */
  right?: ReactNode;
  /** True when the last thing in `right` is a plain `RoundIconButton`: lines its icon up with the margin. */
  isRightIcon?: boolean;
  /** Between the button row and the title: `StepProgress`. */
  below?: ReactNode;
  title?: string;
  subtitle?: string;
  /** `display` for Account's name and Sell's headline. */
  titleSize?: 'title' | 'display';
  /** True when the header stays put above the scroll view instead of scrolling inside it. */
  isPinned?: boolean;
}

const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

/**
 * The header of a screen without a hero photo (SPEC 4.26). It pads itself for
 * the status bar and the sides, so its parent must not. Set `headerShown: false`
 * on the screen. Inside a ScrollView, that needs
 * `contentInsetAdjustmentBehavior="automatic"`; above one, pass `isPinned`.
 */
export function ScreenHeader({
  leading,
  onLeading = goBack,
  right,
  isRightIcon = false,
  below,
  title,
  subtitle,
  titleSize = 'title',
  isPinned = false,
}: ScreenHeaderProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  // iPhone already insets a scroll view below the status bar.
  const statusBar = process.env.EXPO_OS === 'ios' && !isPinned ? 0 : insets.top;
  const hasRow = leading !== undefined || right !== undefined;
  // A tab's title stands alone in the design's 48 high row: 34 high, so 7 above it and 7 below.
  const isTitleAlone = !hasRow && !below && titleSize === 'title';

  return (
    <View
      style={{
        paddingTop: statusBar + (hasRow ? 8 : isTitleAlone ? 23 : 16),
        paddingLeft: pageEdge + insets.left,
        paddingRight: pageEdge + insets.right,
      }}
    >
      {hasRow ? (
        <View style={styles.row}>
          {leading ? (
            <View style={styles.leading}>
              <RoundIconButton
                icon={leading === 'back' ? 'chevronLeft' : 'close'}
                label={leading === 'back' ? 'Back' : 'Close'}
                onPress={onLeading}
                variant="plain"
              />
            </View>
          ) : null}
          <View style={[styles.right, isRightIcon && styles.rightIcon]}>{right}</View>
        </View>
      ) : null}
      {below ? <View style={styles.below}>{below}</View> : null}
      {title ? (
        <Text
          style={[textStyles[titleSize], { color: c.ink }, below ? styles.afterBelow : hasRow && styles.afterRow, isTitleAlone && styles.alone]}
          accessibilityRole="header"
          maxFontSizeMultiplier={titleSize === 'display' ? displayMaxScale : undefined}
        >
          {title}
        </Text>
      ) : null}
      {subtitle ? <Text style={[textStyles.body, styles.subtitle, { color: c.muted }]}>{subtitle}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 },
  // Pulled out so the arrow, not the space around it, lines up with the title.
  leading: { marginLeft: -12 },
  right: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8 },
  rightIcon: { marginRight: -12 },
  below: { marginTop: 8 },
  afterRow: { marginTop: 12 },
  afterBelow: { marginTop: 32 },
  alone: { marginBottom: 7 },
  subtitle: { marginTop: 4 },
});
