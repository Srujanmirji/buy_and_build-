import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { CutOut } from '@/features/ui/CutOut';
import type { PictureName } from '@/features/ui/pictures';
import { displayMaxScale, radius, scale, stackFromScale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

interface PersonBannerProps {
  title: string;
  message: string;
  /** Null for a trade with no cut-out: the words then take the whole card. */
  cut: PictureName | null;
}

/** A tinted card that says one thing, with a person of the trade at its right. */
export function PersonBanner({ title, message, cut }: PersonBannerProps) {
  const c = useColors();
  const { fontScale } = useWindowDimensions();
  return (
    <View style={[styles.card, { backgroundColor: c.tint }]}>
      <View style={styles.words}>
        <Text
          style={[textStyles.title, { color: c.ink }]}
          accessibilityRole="header"
          accessibilityLiveRegion="polite"
          maxFontSizeMultiplier={displayMaxScale}
        >
          {title}
        </Text>
        <Text style={[textStyles.body, { color: c.ink }]}>{message}</Text>
      </View>
      {cut && fontScale < stackFromScale ? (
        <View style={styles.person}>
          <CutOut name={cut} height={186 * scale} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.card,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  words: { flex: 1, gap: 8, paddingVertical: 22, paddingLeft: 18, paddingRight: 12 },
  person: { width: 146 * scale, alignSelf: 'flex-end', paddingTop: 6 },
});
