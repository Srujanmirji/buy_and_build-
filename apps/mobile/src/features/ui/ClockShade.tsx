import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useColors } from '@/lib/useColors';

/** The clock and battery are dark, or white in the dark theme: over a photo they need the page's colour behind them. */
export function ClockShade() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.shade, { height: insets.top + 24 }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="clock" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={c.page} stopOpacity={0.9} />
            <Stop offset="0.5" stopColor={c.page} stopOpacity={0.75} />
            <Stop offset="1" stopColor={c.page} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#clock)" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  shade: { position: 'absolute', top: 0, left: 0, right: 0, pointerEvents: 'none' },
});
