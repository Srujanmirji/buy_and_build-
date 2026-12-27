import { useEffect } from 'react';
import { router } from 'expo-router';
import { AccessibilityInfo, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatPhone } from '@/features/reveals/contactState';
import { Button } from '@/features/ui/Button';
import { HousePanel } from '@/features/ui/HousePanel';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { StickyAction } from '@/features/ui/StickyAction';
import { pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const TITLE = 'Your number is changed';

/** `phone` is the account's new number, E.164. */
export function ChangeNumberDone({ phone }: { phone: string }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  // Both phones: the panel is no live region, so TalkBack would say nothing.
  useEffect(() => AccessibilityInfo.announceForAccessibility(TITLE), []);
  return (
    <View style={[styles.fill, { backgroundColor: c.surface }]}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 16,
          paddingBottom: 24,
          paddingLeft: pageEdge + insets.left,
          paddingRight: pageEdge + insets.right,
        }}
        contentInsetAdjustmentBehavior="never"
      >
        <HousePanel look="good" icon="check" title={TITLE} message="Your listings, leads and saved homes are still here." />
        <OverlapCard>
          <View accessible style={styles.number}>
            <Text style={[textStyles.body, { color: c.muted }]}>You sign in with</Text>
            <Text style={[textStyles.title, { color: c.ink }]} selectable>
              {formatPhone(phone)}
            </Text>
          </View>
        </OverlapCard>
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
  number: { alignItems: 'center', gap: 2 },
});
