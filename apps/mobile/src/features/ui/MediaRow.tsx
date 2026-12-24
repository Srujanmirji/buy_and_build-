import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Button } from '@/features/ui/Button';
import type { IconName } from '@/features/ui/Icon';
import { Photo, type PhotoSource } from '@/features/ui/Photo';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface MediaRowProps {
  /** Null draws a grey box with `fallbackIcon`. */
  photo: PhotoSource;
  /** A camera by default; `pencil` for a draft. */
  fallbackIcon?: IconName;
  title: string;
  /** Between the title and `detail`, darker: "4 BHK villa, Keshwapur" under a price. */
  line?: string;
  /** Quieter line. Pass a `Text` in `labelStrong` inside it for a status word: "Live · 2 people asked". */
  detail?: ReactNode;
  /** Small print under it: "9 years in business · 48 projects". */
  caption?: string;
  /** Left out for a row that opens nothing, such as a paused listing. */
  onPress?: () => void;
  /** `standard`: 104 x 116. `tall`: 116 x 124, for the owner's own listings. */
  size?: 'standard' | 'tall';
  /** A `Badge` above the title: "Live". */
  badge?: ReactNode;
  /** Fades the photo, for a paused listing. Say so in `detail` too. */
  isDimmed?: boolean;
  /** One 48 button over the top right corner, such as More or Save. It stays a separate target. */
  right?: ReactNode;
  /** The words on screen by default. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  /**
   * A second target. `secondary` runs the card's full width under the row ("I'm interested");
   * `quiet` is grey and sits under the words ("See the business").
   */
  action?: { label: string; onPress: () => void; accessibilityLabel?: string; variant?: 'secondary' | 'quiet' };
}

/** A card with a small photo, up to four lines beside it, and an optional button under them. */
export function MediaRow({
  photo,
  fallbackIcon,
  title,
  line,
  detail,
  caption,
  onPress,
  size = 'standard',
  badge,
  isDimmed = false,
  right,
  accessibilityLabel,
  accessibilityHint,
  action,
}: MediaRowProps) {
  const c = useColors();
  const isTall = size === 'tall';
  const isBeside = action?.variant === 'quiet';
  const picture = (
    <View style={[styles.photo, isTall && styles.tall, isDimmed && styles.dimmed]}>
      <Photo source={photo} fallbackIcon={fallbackIcon} />
    </View>
  );
  const words = (
    <View style={!isBeside && styles.words}>
      {badge ? <View style={styles.badge}>{badge}</View> : null}
      <Text style={[isTall ? textStyles.heading : textStyles.rowTitle, right ? styles.besideRight : null, { color: c.ink }]}>{title}</Text>
      {line ? <Text style={[textStyles.note, styles.detail, { color: c.ink }]}>{line}</Text> : null}
      {detail ? <Text style={[textStyles.note, styles.detail, { color: c.muted }]}>{detail}</Text> : null}
      {caption ? (
        <Text style={[textStyles.caption, styles.caption, isTall && styles.tallCaption, { color: c.muted }]}>{caption}</Text>
      ) : null}
    </View>
  );
  const button = action ? (
    <Button
      label={action.label}
      onPress={action.onPress}
      accessibilityLabel={action.accessibilityLabel}
      variant={action.variant ?? 'secondary'}
    />
  ) : null;
  // The same press target around the whole row, or around the words alone beside a button.
  const target = (children: ReactNode, style: StyleProp<ViewStyle>) =>
    onPress ? (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        style={({ pressed }) => [style, pressed && styles.pressed]}
      >
        {children}
      </Pressable>
    ) : (
      <View accessible accessibilityLabel={accessibilityLabel} style={style}>
        {children}
      </View>
    );

  return (
    <View style={[styles.card, { backgroundColor: c.page, borderColor: c.line }]}>
      {isBeside ? (
        <View style={[styles.row, styles.top]}>
          {/* The words are the target a screen reader meets; this only widens the touch. */}
          {onPress ? (
            <Pressable
              onPress={onPress}
              accessible={false}
              focusable={false}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              {picture}
            </Pressable>
          ) : (
            picture
          )}
          <View style={styles.column}>
            {target(words, styles.wordsTarget)}
            {button}
          </View>
        </View>
      ) : (
        <>
          {target(
            <>
              {picture}
              {words}
            </>,
            [styles.row, isTall && styles.tallRow],
          )}
          {button ? <View style={styles.action}>{button}</View> : null}
        </>
      )}
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.card, borderCurve: 'continuous' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 },
  action: { paddingHorizontal: 14, paddingBottom: 14 },
  top: { alignItems: 'flex-start' },
  photo: { width: 104, height: 116, borderRadius: radius.control, borderCurve: 'continuous', overflow: 'hidden' },
  tall: { width: 116, height: 124, borderRadius: radius.segment },
  tallRow: { alignItems: 'flex-start', padding: 12 },
  dimmed: { opacity: 0.45 },
  words: { flex: 1 },
  column: { flex: 1, gap: 8 },
  wordsTarget: { minHeight: 48 },
  badge: { marginBottom: 6 },
  detail: { marginTop: 2 },
  caption: { marginTop: 4 },
  tallCaption: { marginTop: 8 },
  right: { position: 'absolute', top: 4, right: 4 },
  besideRight: { paddingRight: 40 },
  pressed: { opacity: 0.75 },
});
