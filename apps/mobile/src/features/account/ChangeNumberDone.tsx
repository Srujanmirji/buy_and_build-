import { useEffect } from 'react';
import { router } from 'expo-router';
import { AccessibilityInfo, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatPhone } from '@/features/reveals/contactState';
import { Button } from '@/features/ui/Button';
import { CutOut } from '@/features/ui/CutOut';
import { HousePanel } from '@/features/ui/HousePanel';
import { StickyAction } from '@/features/ui/StickyAction';
import { pageEdge, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const TITLE = 'Your number is changed';
const DOTS = [
  { left: 12, top: 12 },
  { right: 12, top: 12 },
  { left: 12, bottom: 12 },
  { right: 12, bottom: 12 },
];

/** `phone` is the account's new number, E.164. */
export function ChangeNumberDone({ phone }: { phone: string }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  // Both phones: the house panel is no live region, so TalkBack would say nothing.
  useEffect(() => AccessibilityInfo.announceForAccessibility(TITLE), []);
  return (
    <View style={[styles.fill, { backgroundColor: c.page }]}>
      <ScrollView
        contentContainerStyle={[
          styles.page,
          {
            paddingTop: insets.top + 16,
            paddingLeft: pageEdge + insets.left,
            paddingRight: pageEdge + insets.right,
          },
        ]}
        contentInsetAdjustmentBehavior="never"
      >
        <HousePanel
          tone="properties"
          icon="check"
          title={TITLE}
          message="Your listings, leads and saved homes are still here."
          art={
            <View style={styles.art}>
              <View style={[styles.plate, { backgroundColor: c.ink }]} accessible>
                {DOTS.map((at, index) => (
                  <View key={index} style={[styles.dot, at, { backgroundColor: c.properties }]} />
                ))}
                <Text style={[textStyles.bodySmall, styles.centre, { color: c.onInk }]}>
                  You sign in with
                </Text>
                <Text style={[textStyles.title, styles.centre, { color: c.onInk }]} selectable>
                  {formatPhone(phone)}
                </Text>
              </View>
              <CutOut name="villaCut" height={180 * scale} />
            </View>
          }
        />
      </ScrollView>
      <StickyAction>
        <Button
          label="Done"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
      </StickyAction>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { flexGrow: 1, paddingBottom: 24 },
  art: { alignSelf: 'stretch', gap: 24 },
  plate: {
    alignSelf: 'stretch',
    paddingHorizontal: 10,
    paddingTop: 18,
    paddingBottom: 20,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  dot: { position: 'absolute', width: 8, height: 8, borderRadius: radius.pill },
  centre: { textAlign: 'center' },
});
