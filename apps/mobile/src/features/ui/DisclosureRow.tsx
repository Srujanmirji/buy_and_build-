import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/features/ui/Icon';
import { Photo, type PhotoSource } from '@/features/ui/Photo';
import { radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface DisclosureRowProps {
  title: string;
  onPress: () => void;
  /** `large`: Account's menu, categories. `medium`: Discover. `small`: settings and form rows. */
  size?: 'large' | 'medium' | 'small';
  /** A second line in grey: under a large title, or small print under a small one. */
  subtitle?: string;
  /** The current answer, before the arrow: "None", "₹2,00,000". Say "Add" when there is none yet. */
  value?: string;
  /** A photo in place of the arrow (Categories). Null draws the no-photo box; leave it out for an arrow. */
  photo?: PhotoSource;
  /** The words on screen by default, in reading order. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  /** `link` when it opens a web page. */
  role?: 'button' | 'link';
}

/** A full-width row that opens something (SPEC 4.11). No line between rows: space separates them. */
export function DisclosureRow({
  title,
  onPress,
  size = 'small',
  subtitle,
  value,
  photo,
  accessibilityLabel,
  accessibilityHint,
  role = 'button',
}: DisclosureRowProps) {
  const c = useColors();
  const isSmall = size === 'small';
  // The arrow belongs to the title's line, not to the middle of both.
  const isArrowOnTitle = size === 'large' && subtitle !== undefined && photo === undefined;
  const titleStyle = { large: textStyles.titleSmall, medium: textStyles.heading, small: textStyles.body }[size];

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel ?? [title, subtitle, value].filter(Boolean).join(', ')}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [
        styles.row,
        isSmall && styles.small,
        photo !== undefined && styles.withPhoto,
        isArrowOnTitle && styles.top,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.words}>
        <Text style={[titleStyle, { color: c.ink }]}>{title}</Text>
        {subtitle ? (
          <Text style={[isSmall ? textStyles.caption : textStyles.body, !isSmall && styles.under, { color: c.muted }]}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? <Text style={[textStyles.bodySmall, styles.value, { color: c.muted }]}>{value}</Text> : null}
      {photo === undefined ? (
        <View style={isArrowOnTitle && styles.arrow}>
          <Icon name="chevronRight" size={isSmall ? 18 : 22} color={c.ink} />
        </View>
      ) : (
        <View style={styles.photo}>
          <Photo source={photo} />
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 12 },
  small: { minHeight: 56, paddingVertical: 8 },
  withPhoto: { minHeight: 112, paddingVertical: 8 },
  top: { alignItems: 'flex-start' },
  // Centres the 22 icon on the title's 30 line.
  arrow: { marginTop: 4 },
  words: { flex: 1 },
  under: { marginTop: 6 },
  value: { flexShrink: 1, maxWidth: '50%', textAlign: 'right' },
  photo: { width: 132 * scale, height: 96 * scale, borderRadius: radius.control, borderCurve: 'continuous', overflow: 'hidden' },
  pressed: { opacity: 0.75 },
});
