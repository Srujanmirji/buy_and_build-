import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/lib/useColors';

/** Once a page scrolls, its words would run under the clock and battery: this hides them there. Goes after the ScrollView. */
export function StatusBarCover({ isShown }: { isShown: boolean }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return isShown ? <View style={[styles.cover, { height: insets.top, backgroundColor: c.page }]} /> : null;
}

const styles = StyleSheet.create({
  cover: { position: 'absolute', top: 0, left: 0, right: 0, pointerEvents: 'none' },
});
