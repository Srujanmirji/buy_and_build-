import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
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
  /** Between the title and `detail`, brighter: "4 BHK villa, Keshwapur" under a price. */
  line?: string;
  /** Quieter line. Pass a `Text` in `labelStrong` inside it for a status word: "Live · 2 people asked". */
  detail?: ReactNode;
  /** Small print under it: "9 years in business · 48 projects". */
  caption?: string;
  /** Left out for a row that opens nothing, such as a paused listing. */
  onPress?: () => void;
  /** `standard`: 96 square. `tall`: 120 x 148, for the owner's own listings. */
  size?: 'standard' | 'tall';
  /** Fades the photo, for a paused listing. Say so in `detail` too. */
  isDimmed?: boolean;
  /** One 48 button over the top right corner, such as More or Save. It stays a separate target. */
  right?: ReactNode;
  /** The words on screen by default. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
}

/** A small photo with up to four lines beside it (SPEC 4.18). */
export function MediaRow({
  photo,
  fallbackIcon,
  title,
  line,
  detail,
  caption,
  onPress,
  size = 'standard',
  isDimmed = false,
  right,
  accessibilityLabel,
  accessibilityHint,
}: MediaRowProps) {
  const c = useColors();
  const isTall = size === 'tall';
  const body = (
    <>
      <View style={[styles.photo, isTall && styles.tall, isDimmed && styles.dimmed]}>
        <Photo source={photo} fallbackIcon={fallbackIcon} />
      </View>
      <View style={[styles.words, isTall && styles.tallWords]}>
        <Text style={[textStyles.heading, right ? styles.besideRight : null, { color: c.ink }]}>{title}</Text>
        {line ? <Text style={[textStyles.body, styles.detail, { color: c.inkSoft }]}>{line}</Text> : null}
        {detail ? <Text style={[textStyles.body, styles.detail, { color: c.muted }]}>{detail}</Text> : null}
        {caption ? (
          <Text style={[textStyles.caption, styles.caption, isTall && styles.tallCaption, { color: c.muted }]}>{caption}</Text>
        ) : null}
      </View>
    </>
  );
  return (
    <View>
      {onPress ? (
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          accessibilityHint={accessibilityHint}
          style={({ pressed }) => [styles.row, isTall && styles.top, pressed && styles.pressed]}
        >
          {body}
        </Pressable>
      ) : (
        <View accessible accessibilityLabel={accessibilityLabel} style={[styles.row, isTall && styles.top]}>
          {body}
        </View>
      )}
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 96, flexDirection: 'row', alignItems: 'center', gap: 16 },
  top: { alignItems: 'flex-start' },
  photo: { width: 96, height: 96, borderRadius: radius.control, borderCurve: 'continuous', overflow: 'hidden' },
  tall: { width: 120, height: 148 },
  dimmed: { opacity: 0.45 },
  words: { flex: 1 },
  tallWords: { paddingTop: 10 },
  detail: { marginTop: 2 },
  caption: { marginTop: 4 },
  tallCaption: { marginTop: 8 },
  // The button's own padding runs into the page margin, so its icon lines up with it.
  right: { position: 'absolute', top: -2, right: -12 },
  besideRight: { paddingRight: 40 },
  pressed: { opacity: 0.75 },
});
