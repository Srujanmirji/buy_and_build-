import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useColors } from '@/lib/useColors';
import { minTouch, radius } from '@/lib/theme';

export interface CardProps {
  /**
   * full: photo on top, full width (search results).
   * row: photo on the left, words on the right (Saved, Similar homes).
   * small: a narrow card for a horizontal carousel (Home).
   */
  variant: 'full' | 'row' | 'small';
  /** The photo, or a placeholder when there is none. */
  media?: ReactNode;
  children: ReactNode;
  onPress?: () => void;
  /** What the whole card announces as one element: the title, price and place. */
  accessibilityLabel: string;
}

/** Width of a carousel card, so the next one peeks in and says "there is more". */
const SMALL_CARD_WIDTH = 220;
const ROW_MEDIA_WIDTH = 112;

/**
 * The card shell every listing, product and pro card is built on (screen 4).
 * Cards sit flat on the page with a Line border: no shadow (DESIGN.md) and
 * never glass (DESIGN-AUDIT.md). What goes inside is the screen's business.
 */
export function Card({ variant, media, children, onPress, accessibilityLabel }: CardProps) {
  const c = useColors();
  const isRow = variant === 'row';

  const body = (
    <>
      {media ? <View style={isRow ? styles.rowMedia : styles.topMedia}>{media}</View> : null}
      <View style={styles.content}>{children}</View>
    </>
  );

  const shell = [
    styles.card,
    { backgroundColor: c.surface, borderColor: c.border },
    isRow && styles.row,
    variant === 'small' && styles.small,
  ];

  if (!onPress) {
    return (
      <View style={shell} accessible accessibilityLabel={accessibilityLabel}>
        {body}
      </View>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [...shell, pressed && { backgroundColor: c.surfaceDim }]}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: minTouch,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    borderWidth: 1,
    overflow: 'hidden',
  },
  row: { flexDirection: 'row' },
  small: { width: SMALL_CARD_WIDTH },
  topMedia: { aspectRatio: 4 / 3 },
  rowMedia: { width: ROW_MEDIA_WIDTH, minHeight: ROW_MEDIA_WIDTH },
  content: { flex: 1, padding: 12, gap: 4 },
});
