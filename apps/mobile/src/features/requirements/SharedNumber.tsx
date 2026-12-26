import { useEffect } from 'react';
import { BackHandler, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { BuyerRequirementForSeller, Listing } from '@buybuild/contracts/types';
import { ownListingName, ownListingPrice } from '@/features/estate/myListings';
import { NoteCard } from '@/features/estate/NoteCard';
import { OwnPhoto } from '@/features/estate/OwnPhoto';
import { formatPhone, formatPhoneShort } from '@/features/reveals/contactState';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { displayMaxScale, pageEdge, radius, textStyles } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';
import { BuyerWants, ReportPost } from './BoardCard';
import { requirementTitle } from './requirementDisplay';

/** What was just sent, and the number that came back. Held in the board's state only: never in a route or a cache. */
export interface Sent {
  requirement: BuyerRequirementForSeller;
  phone: string;
  message: string;
  listing?: Listing;
}

/** Right after a response to a buyer who shares their number (board BuyerNumberShared). Later the number is on the card. */
export function SharedNumber({ sent, onClose }: { sent: Sent; onClose: () => void }) {
  const c = useColors();
  const bottomInset = useBottomInset();
  const { requirement, phone, message, listing } = sent;
  const card = [styles.card, { backgroundColor: c.page }];

  // Drawn in the board's place, so Android Back has to be told to return to it.
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => back.remove();
  }, [onClose]);

  return (
    <View style={[styles.screen, { backgroundColor: c.surface }]}>
      <ScreenHeader leading="back" onLeading={onClose} title="Buyer requirements" isPinned />
      <ScrollView contentContainerStyle={[styles.page, { paddingBottom: 32 + bottomInset }]}>
        <View style={card}>
          <View style={styles.row}>
            <View style={[styles.tick, { backgroundColor: c.goodPale }]}>
              <Icon name="check" size={26} color={c.good} />
            </View>
            <View style={styles.words}>
              <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
                Your response is sent
              </Text>
              <Text style={[textStyles.body, { color: c.muted }]}>
                This buyer shared their number with you.
              </Text>
            </View>
          </View>
          <View style={[styles.number, { borderColor: c.line }]}>
            <Text style={[textStyles.note, { color: c.muted }]}>
              {requirementTitle(requirement)}
            </Text>
            <Text
              style={[textStyles.display, { color: c.ink }]}
              selectable
              maxFontSizeMultiplier={displayMaxScale}
              accessibilityLabel={`Phone number ${formatPhone(phone)}`}
            >
              {formatPhoneShort(phone)}
            </Text>
          </View>
          <Button label="Call the buyer" onPress={() => void Linking.openURL(`tel:${phone}`)} />
        </View>
        <SectionTitle title="What they want" />
        <View style={card}>
          <BuyerWants requirement={requirement} isCityShown />
        </View>
        <SectionTitle title="What you sent" />
        <View style={card}>
          <Text style={[textStyles.body, { color: c.ink }]}>{message}</Text>
          {listing ? (
            <View style={[styles.row, styles.listing, { borderColor: c.line }]}>
              <View style={styles.photo}>
                <OwnPhoto url={imageUri(listing.coverImageUrl, API_BASE_URL)} isThumb />
              </View>
              <View style={styles.words}>
                <Text style={[textStyles.price, { color: c.ink }]}>{ownListingPrice(listing)}</Text>
                <Text style={[textStyles.rowTitle, { color: c.ink }]}>
                  {ownListingName(listing)}
                </Text>
              </View>
            </View>
          ) : null}
        </View>
        <NoteCard
          icon="info"
          title="Before you call"
          message="Call in the daytime and talk only about this home."
          action={<ReportPost requirement={requirement} onBlocked={onClose} />}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingTop: 12, paddingHorizontal: pageEdge, gap: 12 },
  card: { padding: 14, gap: 10, borderRadius: radius.card, borderCurve: 'continuous' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tick: {
    width: 56,
    height: 56,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: { flex: 1 },
  number: { paddingTop: 12, borderTopWidth: 1 },
  listing: { paddingTop: 12, borderTopWidth: 1 },
  photo: {
    width: 72,
    height: 72,
    overflow: 'hidden',
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
});
