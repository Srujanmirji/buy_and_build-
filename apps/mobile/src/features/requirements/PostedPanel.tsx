import { router } from 'expo-router';
import { Image, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/features/ui/Button';
import { HousePanel } from '@/features/ui/HousePanel';
import { PICTURES } from '@/features/ui/pictures';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { pageEdge } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** The bundled villa's width over its height. */
const VILLA_SHAPE = 818 / 419;

/** Sent: a blue house with the villa standing on its floor line, and the two ways on. */
export function PostedPanel({ onAnother }: { onAnother: () => void }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const close = () => (router.canGoBack() ? router.back() : router.replace('/requirements'));

  const villa = (
    <View
      style={[styles.ground, { borderColor: c.ink }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {PICTURES.villaCut === null ? null : (
        <Image source={PICTURES.villaCut} style={styles.villa} />
      )}
    </View>
  );

  return (
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      <ScrollView
        contentContainerStyle={[
          styles.page,
          { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 32 },
        ]}
      >
        <View style={styles.close}>
          <RoundIconButton icon="close" label="Close" variant="onPage" onPress={close} />
        </View>
        <HousePanel
          tone="properties"
          icon="check"
          title="Your requirement is posted"
          message="Approved agents, builders and owners can see it and respond. We tell you when someone does."
          art={villa}
          isAlert
        >
          <Button label="View my requirements" onPress={() => router.replace('/requirements')} />
          <Button label="Post another" variant="secondary" onPress={onAnother} />
        </HousePanel>
      </ScrollView>
      <StatusBarCover />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { flexGrow: 1, paddingHorizontal: pageEdge },
  close: { alignSelf: 'flex-start', marginBottom: 14 },
  // Out to the house's walls, and down to 16 above the buttons.
  ground: {
    alignSelf: 'stretch',
    marginHorizontal: -24,
    marginTop: 20,
    marginBottom: -16,
    borderBottomWidth: 3,
    alignItems: 'center',
  },
  // height: undefined, or Image keeps the file's own height and ignores the ratio.
  villa: { width: '102%', height: undefined, aspectRatio: VILLA_SHAPE },
});
