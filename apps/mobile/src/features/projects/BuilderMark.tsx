import { Image, StyleSheet, Text, View, type ColorValue } from 'react-native';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { initials } from './builderSearch';

interface BuilderMarkProps {
  name: string;
  logoUrl: string | null | undefined;
  size: number;
  fill: ColorValue;
}

/** A builder's logo in a tile, or the first letters of their name. Decorative: the name stands beside it. */
export function BuilderMark({ name, logoUrl, size, fill }: BuilderMarkProps) {
  const c = useColors();
  const logo = imageUri(logoUrl, API_BASE_URL);
  return (
    <View
      style={[styles.tile, { width: size, height: size, backgroundColor: fill }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {logo ? (
        <Image
          source={{ uri: logo }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
        />
      ) : (
        // The tile does not grow, so neither do its letters.
        <Text style={[textStyles.heading, { color: c.ink }]} maxFontSizeMultiplier={1.3}>
          {initials(name)}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    borderRadius: radius.tile,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
