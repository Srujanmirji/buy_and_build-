import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/features/ui/Button';
import { CutOut } from '@/features/ui/CutOut';
import { HouseShape } from '@/features/ui/HouseShape';
import { PlainBag } from '@/features/ui/PlainBag';
import { StickyAction } from '@/features/ui/StickyAction';
import { displayMaxScale, pageEdge, radius, textStyles, tileLabelMaxScale } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** BrandOnboarding's frame and sizes: the pictures scale together from these. */
const DRAWN = {
  width: 412,
  home: { height: 224, bottom: 322 },
  homeLabelBottom: 528,
  house: { height: 366, roof: 45 },
  bag: { width: 166, bottom: 44 },
  worker: { width: 246, height: 370, bottom: -14 },
  labelBottom: 20,
} as const;
/** On a short phone or with large text the page scrolls before the pictures get smaller than this. */
const SCENE_MIN_HEIGHT = 240;
const LABEL_PADDING = 8;

/** The first thing a new person sees, once. Browsing needs no account, so there is one way on. */
export function Welcome({ onBrowse }: { onBrowse: () => void }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };

  return (
    <View style={[styles.page, { backgroundColor: c.propertiesPale }]}>
      <ScrollView contentContainerStyle={styles.content} bounces={false}>
        <View style={[sides, { paddingTop: insets.top + 20 }]}>
          <Text style={[textStyles.heading, { color: c.ink }]}>Buy N Build</Text>
          <Text
            style={[textStyles.display, styles.headline, { color: c.ink }]}
            maxFontSizeMultiplier={displayMaxScale}
            accessibilityRole="header"
          >
            {'Buy, rent or\nbuild a home'}
          </Text>
          <Text style={[textStyles.body, styles.line, { color: c.ink }]}>
            Homes, materials and services near you. Look around without an account.
          </Text>
        </View>
        <Scene />
      </ScrollView>
      <StickyAction>
        <Button label="Browse homes" onPress={onBrowse} />
      </StickyAction>
    </View>
  );
}

/** A home standing behind the Materials and Services houses, in whatever height the words leave. */
function Scene() {
  const { width, fontScale } = useWindowDimensions();
  const [height, setHeight] = useState(0);
  // The label over the home keeps its size as the pictures shrink, so its height comes off first.
  const label = (textStyles.heading.lineHeight ?? 0) * Math.min(fontScale, tileLabelMaxScale) + LABEL_PADDING * 2;
  const k = Math.min(width / DRAWN.width, (height - label) / DRAWN.homeLabelBottom);

  return (
    <View style={styles.scene} onLayout={(event) => setHeight(event.nativeEvent.layout.height)}>
      {height > 0 ? (
        <>
          <View style={[styles.home, { bottom: DRAWN.home.bottom * k }]}>
            <CutOut name="houseCut" height={DRAWN.home.height * k} />
          </View>
          <Label text="Properties" style={{ left: pageEdge, bottom: DRAWN.homeLabelBottom * k }} />
          <View style={styles.houses}>
            <Materials width={width / 2} k={k} />
            <Services width={width / 2} k={k} />
          </View>
        </>
      ) : null}
    </View>
  );
}

function Materials({ width, k }: { width: number; k: number }) {
  const c = useColors();
  const bagWidth = DRAWN.bag.width * k;

  return (
    <View style={{ width }}>
      <HouseShape width={width} height={DRAWN.house.height * k} roof={DRAWN.house.roof * k} fill={c.materials} />
      <View style={[styles.cutOut, { left: (width - bagWidth) / 2, bottom: DRAWN.bag.bottom * k }]}>
        <PlainBag width={bagWidth} />
      </View>
      <Label text="Materials" style={[styles.houseLabel, { bottom: DRAWN.labelBottom * k }]} />
    </View>
  );
}

function Services({ width, k }: { width: number; k: number }) {
  const c = useColors();
  const workerWidth = DRAWN.worker.width * k;

  return (
    <View style={{ width }}>
      <HouseShape width={width} height={DRAWN.house.height * k} roof={DRAWN.house.roof * k} fill={c.services} />
      {/* Wider than his house, as drawn: he leans over into the Materials one. */}
      <View style={[styles.cutOut, { width: workerWidth, left: (width - workerWidth) / 2, bottom: DRAWN.worker.bottom * k }]}>
        <CutOut name="electricianCut" height={DRAWN.worker.height * k} />
      </View>
      <Label text="Services" style={[styles.houseLabel, { bottom: DRAWN.labelBottom * k }]} />
    </View>
  );
}

function Label({ text, style }: { text: string; style: StyleProp<ViewStyle> }) {
  const c = useColors();
  return (
    <View style={[styles.label, { backgroundColor: c.page }, style]}>
      <Text style={[textStyles.heading, styles.labelText, { color: c.ink }]} maxFontSizeMultiplier={tileLabelMaxScale}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { flexGrow: 1 },
  headline: { marginTop: 8 },
  line: { marginTop: 12 },
  scene: { flexGrow: 1, minHeight: SCENE_MIN_HEIGHT, marginTop: 16, overflow: 'hidden' },
  home: { position: 'absolute', left: 0, right: 0 },
  houses: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row' },
  cutOut: { position: 'absolute' },
  houseLabel: { left: pageEdge, right: pageEdge },
  label: {
    position: 'absolute',
    paddingHorizontal: 16,
    paddingVertical: LABEL_PADDING,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  labelText: { textAlign: 'center' },
});
