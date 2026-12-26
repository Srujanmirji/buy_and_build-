import { useEffect } from 'react';
import { router } from 'expo-router';
import { AccessibilityInfo, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/features/ui/Button';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { pageEdge } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';
import { DoneHouse } from './DoneHouse';
import { tradeCut } from './tradePhotos';

/** After listing, once the server has taken it. Stands in for the form, so no link can show it unearned. */
export function BusinessListed({ code, category }: { code: string; category: string }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomInset();
  useEffect(() => AccessibilityInfo.announceForAccessibility('Your business is listed'), []);
  const goToSell = () => router.dismissTo('/sell');

  return (
    <View style={[styles.screen, { backgroundColor: c.surface }]}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingTop: (process.env.EXPO_OS === 'ios' ? 0 : insets.top) + 8,
          paddingHorizontal: pageEdge,
          paddingBottom: 24 + bottomInset,
        }}
      >
        <RoundIconButton icon="close" label="Close" onPress={goToSell} variant="onPage" />
        <View style={styles.house}>
          <DoneHouse
            title="Your business is listed"
            message="People looking for your kind of work can find it now. We review every listing and tell you if anything needs changing."
            cut={tradeCut(category) ?? 'electricianCut'}
            cutHeight={370}
            overlap={-160}
          >
            <Button
              label="View your business"
              onPress={() => router.replace(`/services/${code}`)}
            />
            <Button label="Go to Sell" variant="secondary" onPress={goToSell} />
          </DoneHouse>
        </View>
      </ScrollView>
      <StatusBarCover />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  house: { marginTop: 6 },
});
