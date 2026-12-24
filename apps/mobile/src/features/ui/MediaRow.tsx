import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Photo, type PhotoSource } from '@/features/ui/Photo';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface MediaRowProps {
  /** Null draws a grey box with a camera. */
  photo: PhotoSource;
  title: string;
  /** Second line. Pass a `Text` in `labelStrong` inside it for a status word: "Live · 2 people asked". */
  detail?: ReactNode;
  /** Small print under it: "9 years in business · 48 projects". */
  caption?: string;
  onPress: () => void;
  /** `standard`: 96 square. `tall`: 120 x 148, for the owner's own listings. */
  size?: 'standard' | 'tall';
  /** Fades the photo, for a paused listing. Say so in `detail` too. */
  isDimmed?: boolean;
  /** A button beside the row, such as More or Save. It stays a separate target. */
  right?: ReactNode;
  /** The words on screen by default. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
}

/** A small photo with up to three lines beside it (SPEC 4.18). */
export function MediaRow({
  photo,
  title,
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
  return (
    <View style={styles.outer}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        style={({ pressed }) => [styles.row, isTall && styles.top, pressed && styles.pressed]}
      >
        <View style={[styles.photo, isTall && styles.tall, isDimmed && styles.dimmed]}>
          <Photo source={photo} />
        </View>
        <View style={[styles.words, isTall && styles.tallWords]}>
          <Text style={[textStyles.heading, { color: c.ink }]}>{title}</Text>
          {detail ? <Text style={[textStyles.body, styles.detail, { color: c.muted }]}>{detail}</Text> : null}
          {caption ? <Text style={[textStyles.caption, styles.caption, { color: c.muted }]}>{caption}</Text> : null}
        </View>
      </Pressable>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { flexDirection: 'row', alignItems: 'flex-start' },
  row: { flex: 1, minHeight: 96, flexDirection: 'row', alignItems: 'center', gap: 16 },
  top: { alignItems: 'flex-start' },
  photo: { width: 96, height: 96, borderRadius: radius.control, borderCurve: 'continuous', overflow: 'hidden' },
  tall: { width: 120, height: 148 },
  dimmed: { opacity: 0.45 },
  words: { flex: 1 },
  tallWords: { paddingTop: 10 },
  detail: { marginTop: 2 },
  caption: { marginTop: 4 },
  pressed: { opacity: 0.75 },
});
