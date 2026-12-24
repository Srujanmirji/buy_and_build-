import { useState } from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';

/**
 * Whether every word of `title` fits `column` on one line, so that a picture can
 * stand beside it. Measured with the phone's own font and text size: put
 * `probe` anywhere in the same screen. True until it has been measured.
 */
export function useTitleFits(
  title: string,
  column: number,
  style: StyleProp<TextStyle>,
  maxScale?: number,
) {
  const [widest, setWidest] = useState(0);
  const probe = (
    <View
      style={styles.probe}
      onLayout={({ nativeEvent }) => setWidest(nativeEvent.layout.width)}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {title.split(' ').map((word, index) => (
        <Text key={index} style={style} maxFontSizeMultiplier={maxScale}>
          {word}
        </Text>
      ))}
    </View>
  );
  return { fits: widest <= column, probe };
}

const styles = StyleSheet.create({
  probe: { position: 'absolute', alignItems: 'flex-start', opacity: 0, pointerEvents: 'none' },
});
