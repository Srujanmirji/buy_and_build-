import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { useColors } from '@/lib/useColors';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { goBack } from './DetailHero';

/** Grey blocks where the photo, price and button will be, as the design's Loading draws a hero. */
export function ListingLoading() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const photo = (width * 640) / 412;
  const raised = { backgroundColor: c.raised };

  return (
    <View>
      <View style={[styles.photo, { height: photo - 164, backgroundColor: c.surface }]} />
      <View style={[styles.back, { height: photo - 120, paddingTop: (process.env.EXPO_OS === 'ios' ? 0 : insets.top) + 8 }]}>
        <RoundIconButton icon="chevronLeft" label="Back" onPress={goBack} />
      </View>
      <View style={styles.words} accessible accessibilityRole="progressbar" accessibilityLabel="Loading this home">
        <View style={[styles.price, raised]} />
        <View style={[styles.line, raised]} />
        <View style={[styles.button, { backgroundColor: c.surface }]} />
        <Text style={[textStyles.caption, styles.note, { color: c.muted }]}>Loading this home</Text>
      </View>
    </View>
  );
}

/** A home that left the market, or whose poster paused it. The link was good once, so it says where to go next. */
export function ListingGone({ title, message, onSearch }: { title: string; message: string; onSearch: () => void }) {
  const c = useColors();
  const { height } = useWindowDimensions();
  return (
    <>
      <ScreenHeader leading="back" />
      <View style={[styles.gone, { paddingTop: Math.round((height * 244) / 915) }]}>
        <View style={styles.icon}>
          <Icon name="home" size={40} color={c.muted} />
        </View>
        <Text style={[textStyles.title, styles.title, { color: c.ink }]} accessibilityRole="header">
          {title}
        </Text>
        <Text style={[textStyles.body, styles.message, { color: c.inkSoft }]}>{message}</Text>
        <Button label="Search homes" onPress={onSearch} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  photo: { position: 'absolute', top: 0, left: 0, right: 0 },
  back: { paddingHorizontal: pageEdge },
  words: { paddingHorizontal: pageEdge },
  price: { width: 172, height: 40, borderRadius: radius.pill },
  line: { width: 208, height: 14, borderRadius: radius.pill, marginTop: 16 },
  button: { height: 56, borderRadius: radius.pill, marginTop: 40 },
  note: { marginTop: 12, textAlign: 'center' },
  gone: { paddingHorizontal: pageEdge },
  icon: { marginLeft: -6 },
  title: { marginTop: 20 },
  message: { marginTop: 8, marginBottom: 28 },
});
