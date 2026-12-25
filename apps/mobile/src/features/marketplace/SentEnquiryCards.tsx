import { router } from 'expo-router';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { MyMaterialEnquiry } from '@buybuild/contracts/types';
import { Button } from '@/features/ui/Button';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { Photo } from '@/features/ui/Photo';
import { PlainBag } from '@/features/ui/PlainBag';
import { ASSET_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { displayMaxScale, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { enquiryWhen } from '../seller/enquiries';
import { askedLine, enquiryName, featureAmount, isBaggedCement, sentToWords } from './myEnquiries';

/** How far the newest enquiry's card reaches up over the header. */
export const SENT_OVERLAP = 56;

/** The drawn bag's width on the newest card. */
const BAG = 110 * scale;

/** The smallest a long count may shrink to. */
const COUNT_MIN_SIZE = 20;

const openShop = (sellerId: string) => router.push(`/shop/${sellerId}`);

/** The buyer's own words, as plain text. */
function Message({ text }: { text: string }) {
  const c = useColors();
  return (
    <View style={[styles.message, { backgroundColor: c.materialsPale }]}>
      <Text style={[textStyles.bodySmall, { color: c.ink }]}>“{text}”</Text>
    </View>
  );
}

/** The newest one: how much on amber beside the product, then each shop that has it. */
export function SentFeature({ enquiry }: { enquiry: MyMaterialEnquiry }) {
  const c = useColors();
  const { fontScale } = useWindowDimensions();
  // The floor is a share of the enlarged text, so it falls as the phone's text size grows.
  const countFloor = COUNT_MIN_SIZE / (textStyles.display.fontSize * Math.min(Math.max(fontScale, 1), displayMaxScale));
  const { skuCode, message, sellers } = enquiry;
  const { count, line } = featureAmount(enquiry);
  const photo = imageUri(enquiry.imageUrl, ASSET_BASE_URL);
  return (
    <OverlapCard lift={SENT_OVERLAP} padding={0}>
      <View style={[styles.top, { backgroundColor: c.materials }]}>
        <View style={styles.grow}>
          <Text style={[textStyles.labelSmall, { color: c.ink }]}>
            {enquiryWhen(enquiry.createdAt, new Date())}
          </Text>
          {count === null ? (
            <Text style={[textStyles.title, { color: c.ink }]}>{line}</Text>
          ) : (
            <View>
              <Text
                style={[textStyles.display, { color: c.ink }]}
                maxFontSizeMultiplier={displayMaxScale}
                // A lakh of bricks is one number: it shrinks and never breaks.
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={countFloor}
              >
                {count}
              </Text>
              <Text style={[textStyles.label, { color: c.ink }]}>{line}</Text>
            </View>
          )}
        </View>
        <View style={styles.cutout}>
          {isBaggedCement(enquiry) ? (
            <PlainBag width={BAG} />
          ) : (
            <Photo
              source={photo}
              fallbackIcon="shop"
              iconSize={40}
              isOnPlate
              plateColor={c.materialsPale}
            />
          )}
        </View>
      </View>
      <View style={styles.body}>
        <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
          {enquiryName(enquiry)}
        </Text>
        {message ? <Message text={message} /> : null}
        <Text style={[textStyles.labelSmall, { color: c.ink }]}>{sentToWords(sellers.length)}</Text>
        {sellers.map((seller) => (
          <View key={seller.sellerId} style={[styles.shop, { borderTopColor: c.line }]}>
            <View style={styles.shopWords}>
              <Text style={[textStyles.rowTitle, { color: c.ink }]}>{seller.businessName}</Text>
              <Text style={[textStyles.note, { color: c.muted }]}>Has your name and number</Text>
            </View>
            <Button
              label="See shop"
              variant="quiet"
              size="pill"
              accessibilityLabel={`See shop: ${seller.businessName}`}
              onPress={() => openShop(seller.sellerId)}
            />
          </View>
        ))}
        {/* The product's page is where its other sellers are. A general enquiry has none. */}
        {skuCode ? (
          <Button label="Ask another shop" onPress={() => router.push(`/material/${skuCode}`)} />
        ) : null}
      </View>
    </OverlapCard>
  );
}

export function SentRow({ enquiry }: { enquiry: MyMaterialEnquiry }) {
  const c = useColors();
  return (
    <View style={[styles.row, { borderColor: c.line }]}>
      <View style={[styles.thumb, { backgroundColor: c.materialsPale }]}>
        {isBaggedCement(enquiry) ? (
          <PlainBag width={BAG * 0.6} />
        ) : (
          <Photo
            source={imageUri(enquiry.imageUrl, ASSET_BASE_URL)}
            fallbackIcon="shop"
            iconSize={32}
            isOnPlate
            plateColor={c.materialsPale}
          />
        )}
      </View>
      <View style={styles.rowWords}>
        <Text style={[textStyles.caption, { color: c.muted }]}>
          {enquiryWhen(enquiry.createdAt, new Date())}
        </Text>
        <Text style={[textStyles.rowTitle, { color: c.ink }]} accessibilityRole="header">
          {enquiryName(enquiry)}
        </Text>
        <Text style={[textStyles.bodySmall, { color: c.ink }]}>{askedLine(enquiry)}</Text>
        {enquiry.message ? (
          <Text style={[textStyles.bodySmall, { color: c.ink }]}>“{enquiry.message}”</Text>
        ) : null}
        <View style={styles.actions}>
          {enquiry.sellers.map((seller) => (
            <Button
              key={seller.sellerId}
              label={`See ${seller.businessName}`}
              variant="quiet"
              size="pill"
              isStretched
              onPress={() => openShop(seller.sellerId)}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  top: {
    flexDirection: 'row',
    gap: 12,
    padding: 18,
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    borderCurve: 'continuous',
  },
  grow: { flex: 1, gap: 14, justifyContent: 'space-between' },
  cutout: {
    width: '42%',
    minHeight: 150,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    overflow: 'hidden',
  },
  body: { padding: 18, gap: 12 },
  message: { padding: 14, borderRadius: radius.control, borderCurve: 'continuous' },
  shop: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  shopWords: { flexGrow: 1, flexShrink: 1 },
  row: {
    flexDirection: 'row',
    gap: 14,
    padding: 14,
    borderWidth: 1,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  thumb: {
    width: 96,
    height: 112,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowWords: { flex: 1, gap: 2 },
  actions: { marginTop: 10, gap: 8 },
});
