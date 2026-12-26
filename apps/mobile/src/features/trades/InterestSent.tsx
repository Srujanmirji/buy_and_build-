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
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { pageEdge, textStyles } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';
import { DoneHouse } from './DoneHouse';
import { tradeCut } from './tradePhotos';
import type { SendInterest, SentInterest } from './useSendInterest';
import { WorkNeededSheet } from './WorkNeededSheet';

interface InterestSentProps extends SentInterest {
  onClose: () => void;
  /** Sent from a card on a tab's screen, which has the floating bar under it. */
  isInTab?: boolean;
}

/**
 * After "I'm interested", once the server has taken it: exactly what the
 * business was told. It stands in for the screen it was sent from, so no link
 * can open it without anything having been sent.
 */
export function InterestSent({ provider, area, work, onClose, isInTab = false }: InterestSentProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomInset();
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

  return (
    <View style={[styles.screen, { backgroundColor: c.surface }]}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingTop: (process.env.EXPO_OS === 'ios' ? 0 : insets.top) + 8,
          paddingHorizontal: pageEdge,
          paddingBottom: isInTab ? PAGE_END + tabSpace : 24 + bottomInset,
        }}
      >
        <RoundIconButton icon="close" label="Close" onPress={onClose} variant="onPage" />
        <View style={styles.house}>
          <DoneHouse
            title="Interest sent"
            message={`${provider.businessName} does not see your name or number.`}
            cut={tradeCut(provider.category) ?? 'contractorCut'}
            cutHeight={310}
            overlap={-122}
          >
            <Button label="See my interests" onPress={seeAll} />
          </DoneHouse>
        </View>
        <Text
          style={[textStyles.heading, styles.heading, { color: c.ink }]}
          accessibilityRole="header"
        >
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
      </ScrollView>
      <StatusBarCover />
    </View>
  );
}

/**
 * A tab screen with "Interest sent" over it, and the question asked before
 * sending. The screen stays mounted, so closing returns to the business that
 * was tapped, not to the top of the list.
 */
export function WithSent({
  interest,
  children,
}: {
  interest: SendInterest;
  children: ReactNode;
}) {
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
  house: { marginTop: 6 },
  heading: { marginTop: 28, marginBottom: 10 },
});
