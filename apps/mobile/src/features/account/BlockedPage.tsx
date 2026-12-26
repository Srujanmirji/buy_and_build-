import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { pageEdge, radius } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';
import type { AccountBlock } from './accountBlock';
import { BlockedNotice } from './BlockedNotice';
import { IconRow } from './IconRow';
import { RowCard } from './RowCard';

/** What the server still lets a blocked account do, and what it refuses (blocked-write-guard.ts). */
const CANNOT = ['Post or edit a listing', 'Ask for a phone number', 'Send an enquiry'];
const CAN = ['Browse and save homes', 'Read notifications', 'Write to support'];

/** A whole page in place of a posting form. */
export function BlockedPage({
  block,
  leading,
}: {
  block: AccountBlock;
  leading: 'back' | 'close';
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomInset();
  const { isScrolled, scrolling } = useScrolled();

  return (
    <View style={[styles.screen, { backgroundColor: c.surface }]}>
      <ScrollView
        {...scrolling}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: 32 + bottomInset }}
      >
        <ScreenHeader leading={leading} title="Account blocked" />
        <View style={{ paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right }}>
          <OverlapCard padding={16}>
            <View style={[styles.circle, { backgroundColor: c.dangerPale }]}>
              <Icon name="lock" size={36} color={c.ink} />
            </View>
            <BlockedNotice block={block} isModal={leading === 'close'} />
            <View style={styles.browse}>
              <Button
                label="Keep browsing"
                variant="secondary"
                onPress={() => router.dismissTo('/')}
              />
            </View>
          </OverlapCard>
          <View style={styles.lists}>
            <SectionTitle title="You can’t" />
            <RowCard>
              {CANNOT.map((each) => (
                <IconRow key={each} icon="close" title={each} />
              ))}
            </RowCard>
          </View>
          <View style={styles.lists}>
            <SectionTitle title="You still can" />
            <RowCard>
              {CAN.map((each) => (
                <IconRow key={each} icon="check" title={each} look="tint" />
              ))}
            </RowCard>
          </View>
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  circle: { width: 84, height: 84, marginBottom: 14, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  browse: { marginTop: 10 },
  lists: { marginTop: 20, gap: 10 },
});
