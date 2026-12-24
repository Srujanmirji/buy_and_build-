import { Stack, router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';
import { pageEdge, textStyles } from '@/lib/theme';

/**
 * After a business is listed from sell/service. A business has no photo, so it
 * takes the words and buttons of the property one (features/estate/post/PostDone).
 */
export default function Posted() {
  const c = useColors();
  const bottomInset = useBottomInset();
  const { code } = useLocalSearchParams<{ code?: string }>();
  const goToSell = () => router.dismissTo('/sell');

  return (
    <>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: c.page }}
        contentContainerStyle={{ paddingBottom: Math.max(32, bottomInset + 16) }}
      >
        <Stack.Screen options={{ title: '', headerShown: false }} />
        <ScreenHeader leading="close" onLeading={goToSell} title="Your business is listed" titleSize="display" />
        <View style={styles.main}>
          <Text style={[textStyles.body, { color: c.inkSoft }]}>
            People looking for your kind of work can find it now. We review every listing and tell you if anything needs changing.
          </Text>
          {code ? (
            <Text style={[textStyles.caption, styles.code, { color: c.muted }]} selectable>
              Listing {code}
            </Text>
          ) : null}
          <View style={styles.buttons}>
            {code ? <Button label="View your business" onPress={() => router.dismissTo(`/services/${code}`)} /> : null}
            <Button label="Go to Sell" variant="secondary" onPress={goToSell} />
          </View>
        </View>
      </ScrollView>
      <StatusBarCover />
    </>
  );
}

const styles = StyleSheet.create({
  main: { paddingTop: 10, paddingHorizontal: pageEdge },
  code: { marginTop: 8 },
  buttons: { marginTop: 24, gap: 8 },
});
