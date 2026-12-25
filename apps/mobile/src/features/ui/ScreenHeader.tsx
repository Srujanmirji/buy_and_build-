import type { ReactNode } from 'react';
import { router } from 'expo-router';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { toneColors, type SectionTone } from '@/features/ui/tone';
import { displayMaxScale, pageEdge, stackFromScale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface ScreenHeaderProps {
  /** Left button. Leave out on a tab's first screen. */
  leading?: 'back' | 'close';
  /** What that button does. By default it goes back, or Home when nothing is behind this screen. */
  onLeading?: () => void;
  /** Right side: a `RoundIconButton`, a `TextLink`, or a word. With no `leading` or `below` it sits beside the title, or under it at large text sizes. */
  right?: ReactNode;
  /** True when the last thing in `right` is a plain `RoundIconButton`: lines its icon up with the margin. */
  isRightIcon?: boolean;
  /** Between the button row and the title: `StepProgress`. */
  below?: ReactNode;
  title?: string;
  subtitle?: string;
  /** `display` for Account's name and Sell's headline; `headline` (40) asks a guest to sign in. */
  titleSize?: 'title' | 'display' | 'headline';
  /** True when the header stays put above the scroll view instead of scrolling inside it. */
  isPinned?: boolean;
  /** A tinted band behind the header and the status bar. Left out, the header is plain. */
  tone?: SectionTone;
  /** A picture at the right of the title, standing behind the words and cut off by the tint's foot. */
  art?: ReactNode;
  /** The words' part of the row beside `art`, when the title needs more than 54%. */
  artWords?: `${number}%`;
  /** More tint under the words, for an `OverlapCard` with the same `lift` to sit on. */
  overlap?: number;
  /** Space above a title with no button row over it. A tab's tinted first screen is drawn with 12. */
  top?: number;
  /** Under the title, inside the tint: a search field, a segmented switch, filter chips. */
  children?: ReactNode;
}

const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
const TITLE_STYLES = { title: textStyles.pageTitle, display: textStyles.display, headline: textStyles.headline };
/** How far the tint reaches above an iPhone's scroll view, so that pulling it down shows no white gap. */
const BOUNCE = 600;

/**
 * The header of a screen without a hero photo (SPEC 4.26). It pads itself for
 * the status bar and the sides, so its parent must not. Set `headerShown: false`
 * on the screen. Inside a ScrollView, that needs
 * `contentInsetAdjustmentBehavior="automatic"`; above one, pass `isPinned`.
 */
export function ScreenHeader({
  isPinned = false,
  tone,
  overlap = 0,
  top = 20,
  ...content
}: ScreenHeaderProps) {
  const insets = useSafeAreaInsets();
  const { leading, right, below, title, children } = content;
  // iPhone already insets a scroll view below the status bar, so there the tint has to reach up over it.
  const isInset = process.env.EXPO_OS === 'ios' && !isPinned;
  const bleed = isInset && tone ? insets.top + BOUNCE : 0;
  const isBeside = right !== undefined && leading === undefined && !below && title !== undefined;
  const hasRow = leading !== undefined || (right !== undefined && !isBeside);

  return (
    <View
      style={{
        // `art` runs off the foot of the tint, as drawn.
        overflow: content.art ? 'hidden' : 'visible',
        backgroundColor: tone ? toneColors(tone).pale : undefined,
        marginTop: -bleed,
        paddingTop: bleed + (isInset ? 0 : insets.top) + (hasRow ? 8 : top),
        paddingBottom: (tone ? 24 : 0) + overlap,
        paddingLeft: pageEdge + insets.left,
        paddingRight: pageEdge + insets.right,
      }}
    >
      {hasRow ? <ButtonRow {...content} isTinted={tone !== undefined} /> : null}
      {below ? <View style={styles.below}>{below}</View> : null}
      <TitleBlock {...content} isTinted={tone !== undefined} hasRow={hasRow} isBeside={isBeside} />
      {children ? <View style={styles.under}>{children}</View> : null}
    </View>
  );
}

function ButtonRow({
  leading,
  onLeading = goBack,
  right,
  isRightIcon,
  isTinted,
}: ScreenHeaderProps & { isTinted: boolean }) {
  return (
    <View style={styles.row}>
      {leading ? (
        <View style={!isTinted && styles.leading}>
          <RoundIconButton
            icon={leading === 'back' ? 'chevronLeft' : 'close'}
            label={leading === 'back' ? 'Back' : 'Close'}
            onPress={onLeading}
            // A white square on the tint; no fill on a white page, where it would not show.
            variant={isTinted ? 'onPhoto' : 'plain'}
          />
        </View>
      ) : null}
      <View style={[styles.right, isRightIcon && !isTinted && styles.rightIcon]}>{right}</View>
    </View>
  );
}

type TitleBlockProps = ScreenHeaderProps & { isTinted: boolean; hasRow: boolean; isBeside: boolean };

function TitleBlock({
  title,
  subtitle,
  titleSize = 'title',
  art,
  artWords,
  right,
  below,
  isTinted,
  hasRow,
  isBeside,
}: TitleBlockProps) {
  const c = useColors();
  const { fontScale } = useWindowDimensions();
  const isStacked = isBeside && fontScale > stackFromScale;
  if (!title && !subtitle && !art) return null;
  return (
    <View style={[styles.heading, isStacked && styles.stacked, below ? styles.afterBelow : hasRow && styles.afterRow]}>
      {/* First, so the words are drawn over it. */}
      {art ? <View style={styles.art}>{art}</View> : null}
      <View style={[!isStacked && styles.words, art ? [styles.besideArt, artWords !== undefined && { width: artWords }] : null]}>
        {title ? (
          <Text
            style={[
              TITLE_STYLES[titleSize],
              { color: c.ink },
            ]}
            accessibilityRole="header"
            maxFontSizeMultiplier={displayMaxScale}
          >
            {title}
          </Text>
        ) : null}
        {subtitle ? (
          <Text style={[textStyles.body, styles.subtitle, { color: isTinted ? c.ink : c.muted }]}>{subtitle}</Text>
        ) : null}
      </View>
      {isBeside ? right : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 },
  // Pulled out so the arrow, not the space around it, lines up with the title.
  leading: { marginLeft: -12 },
  right: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
  },
  rightIcon: { marginRight: -12 },
  below: { marginTop: 14 },
  under: { marginTop: 18, gap: 10 },
  // Over what is under the title: a calculator's picture reaches up behind the words.
  heading: { flexDirection: 'row', alignItems: 'center', gap: 12, zIndex: 1 },
  stacked: { flexDirection: 'column', alignItems: 'flex-start' },
  words: { flex: 1 },
  // 200 of the 372 between the margins; `flex` would give the words the whole row.
  besideArt: { flex: 0, width: '54%' },
  art: { position: 'absolute', top: 0, right: 4 - pageEdge, pointerEvents: 'none' },
  afterRow: { marginTop: 14 },
  afterBelow: { marginTop: 18 },
  subtitle: { marginTop: 6 },
});
