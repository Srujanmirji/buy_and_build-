import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SupportTicketReceipt } from '@buybuild/contracts/types';
import { Button } from '@/features/ui/Button';
import { HousePanel } from '@/features/ui/HousePanel';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useAnnounce } from '@/lib/useAnnounce';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';
import { sentWords } from './askTeam';

interface AskTeamSentProps {
  receipt: SupportTicketReceipt;
  email: string;
  productName: string;
  pincode: string | null;
}

const TITLE = 'Our team has your question';

/** The house that holds the reference the server gave. */
export function AskTeamSent({ receipt, email, productName, pincode }: AskTeamSentProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomInset();
  const message = `We will reply to ${email}.`;
  useAnnounce(`${TITLE}. ${message} Your reference is ${receipt.ticketCode}.`);

  return (
    <ScrollView
      style={{ backgroundColor: c.page }}
      contentContainerStyle={[
        styles.page,
        {
          paddingTop: insets.top + 8,
          paddingBottom: 24 + bottomInset,
          paddingLeft: pageEdge + insets.left,
          paddingRight: pageEdge + insets.right,
        },
      ]}
    >
      <View style={styles.close}>
        <RoundIconButton
          icon="close"
          label="Close"
          onPress={() => (router.canGoBack() ? router.back() : router.dismissTo('/materials'))}
          variant="onPage"
        />
      </View>
      <HousePanel
        tone="materials"
        icon="mail"
        title={TITLE}
        message={message}
        isAlert
        art={
          <View style={[styles.ticket, { backgroundColor: c.page }]}>
            <View>
              <Text style={[textStyles.note, { color: c.ink }]}>Your reference</Text>
              <Text style={[textStyles.titleSmall, { color: c.ink }]} selectable>
                {receipt.ticketCode}
              </Text>
            </View>
            <View>
              <Text style={[textStyles.label, { color: c.ink }]}>{productName}</Text>
              {pincode === null ? null : (
                <Text style={[textStyles.body, { color: c.ink }]}>At {pincode}</Text>
              )}
            </View>
            <View style={[styles.tear, { borderColor: c.muted }]} />
            <Text style={[textStyles.note, { color: c.ink }]}>
              {sentWords(receipt.createdAt, new Date())}
            </Text>
          </View>
        }
      >
        <Button label="Back to materials" onPress={() => router.dismissTo('/materials')} />
        <Button
          label="See all categories"
          variant="secondary"
          onPress={() => router.dismissTo('/categories')}
        />
      </HousePanel>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, gap: 20 },
  close: { alignItems: 'flex-start' },
  ticket: {
    alignSelf: 'stretch',
    padding: 20,
    gap: 14,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  // A whole border on a view with no height: iPhone draws no dashes on one side alone.
  tear: { height: 0, borderWidth: 1, borderStyle: 'dashed' },
});
