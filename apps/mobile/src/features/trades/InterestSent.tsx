import { useCallback, useEffect, type ReactNode } from 'react';
import { router, useFocusEffect } from 'expo-router';
import {
  AccessibilityInfo,
  BackHandler,
  Keyboard,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { Button } from '@/features/ui/Button';
import { FactRows } from '@/features/ui/FactRows';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { StickyAction } from '@/features/ui/StickyAction';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { IconRow, RowsCard } from './IconRow';
import { PersonBanner } from './PersonBanner';
import { tradeCut } from './tradePhotos';
import type { SendInterest, SentInterest } from './useSendInterest';
import { WorkNeededSheet } from './WorkNeededSheet';

interface InterestSentProps extends SentInterest {
  onClose: () => void;
  /** The business whose page this stands in for, if any: closing is then the way back to that one. */
  pageOf?: string;
  /** Sent from a card on a tab's screen, which has the floating bar under it. */
  isInTab?: boolean;
}

/**
 * After "I'm interested", once the server has taken it: exactly what the
 * business was told. It stands in for the screen it was sent from, so no link
 * can open it without anything having been sent.
 */
export function InterestSent({
  provider,
  area,
  work,
  onClose,
  pageOf,
  isInTab = false,
}: InterestSentProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace();

  useEffect(() => {
    Keyboard.dismiss();
    AccessibilityInfo.announceForAccessibility('Interest sent');
  }, []);
  // Android's Back closes this, as the cross does. Only while its screen is the one in front.
  useFocusEffect(
    useCallback(() => {
      const back = BackHandler.addEventListener('hardwareBackPress', () => {
        onClose();
        return true;
      });
      return () => back.remove();
    }, [onClose]),
  );

  const seeAll = () => {
    onClose();
    // From a tab's screen this only changes tab; from a business's page it also leaves the page.
    if (isInTab) router.navigate('/interests');
    else router.dismissTo('/interests');
  };

  const seeBusiness = () => {
    onClose();
    // A page also sends for the others it lists, and their number is not on it.
    if (provider.listingCode !== pageOf) router.push(`/services/${provider.listingCode}`);
  };
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };

  return (
    <View style={[styles.screen, { backgroundColor: c.surface }]}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: isInTab ? PAGE_END + tabSpace : 24 }}
      >
        <ScreenHeader leading="close" onLeading={onClose} title={provider.businessName} />
        <View style={[styles.page, sides]}>
          <PersonBanner
            title="Interest sent"
            message="They do not see your name or number."
            cut={tradeCut(provider.category) ?? 'contractorCut'}
          />
          <View style={[styles.card, { backgroundColor: c.page }]}>
            <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
              All they see
            </Text>
            <FactRows
              facts={[
                // The design says "City"; what is sent is the district of the buyer's pincode.
                ...(area === null ? [] : [{ label: 'District', value: area }]),
                { label: 'Sent', value: 'Today' },
                { label: 'Work needed', value: work },
              ]}
            />
          </View>
          <SectionTitle title="Want an answer?" />
          <RowsCard>
            <IconRow
              icon="phone"
              title="See the number"
              subtitle="On their page. You make the first call."
              onPress={seeBusiness}
            />
          </RowsCard>
          <Button label="Keep looking" variant="secondary" onPress={onClose} />
          {isInTab ? <Button label="See my interests" onPress={seeAll} /> : null}
        </View>
      </ScrollView>
      <StatusBarCover />
      {isInTab ? null : (
        <StickyAction>
          <Button label="See my interests" onPress={seeAll} />
        </StickyAction>
      )}
    </View>
  );
}

/**
 * A tab screen with "Interest sent" over it, and the question asked before
 * sending. The screen stays mounted, so closing returns to the business that
 * was tapped, not to the top of the list.
 */
export function WithSent({ interest, children }: { interest: SendInterest; children: ReactNode }) {
  const { sent, close } = interest;
  return (
    <View style={styles.screen}>
      <View
        collapsable={false}
        style={styles.screen}
        accessibilityElementsHidden={sent !== null}
        importantForAccessibility={sent ? 'no-hide-descendants' : 'auto'}
      >
        {children}
      </View>
      {sent ? (
        <View style={StyleSheet.absoluteFill}>
          <InterestSent {...sent} onClose={close} isInTab />
        </View>
      ) : null}
      <WorkNeededSheet interest={interest} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { gap: 12 },
  card: { padding: 14, borderRadius: radius.card, borderCurve: 'continuous' },
});
