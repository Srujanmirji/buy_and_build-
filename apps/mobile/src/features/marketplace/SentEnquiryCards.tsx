import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import type { MyMaterialEnquiry } from '@buybuild/contracts/types';
import { Button } from '@/features/ui/Button';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { Photo } from '@/features/ui/Photo';
import { PlainBag } from '@/features/ui/PlainBag';
import { ASSET_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { enquiryWhen } from '../seller/enquiries';
import { askedLine, enquiryName, isBaggedCement, sentToWords } from './myEnquiries';

/** One enquiry the buyer sent: what they asked for, then each shop that has it. */
export function SentCard({ enquiry }: { enquiry: MyMaterialEnquiry }) {
  const c = useColors();
  const { skuCode, message, sellers } = enquiry;
  return (
    <OverlapCard>
      <View style={styles.card}>
        <View style={styles.top}>
          <View style={[styles.thumb, { backgroundColor: c.tint }]}>
            {isBaggedCement(enquiry) ? (
              <PlainBag width={50} />
            ) : (
              <Photo source={imageUri(enquiry.imageUrl, ASSET_BASE_URL)} fallbackIcon="shop" iconSize={30} isOnPlate plateColor={c.tint} />
            )}
          </View>
          <View style={styles.words}>
            <Text style={[textStyles.note, { color: c.muted }]}>{enquiryWhen(enquiry.createdAt, new Date())}</Text>
            <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
              {enquiryName(enquiry)}
            </Text>
            <Text style={[textStyles.body, { color: c.ink }]}>{askedLine(enquiry)}</Text>
          </View>
        </View>
        {/* The buyer's own words, as plain text. */}
        {message ? <Text style={[textStyles.body, styles.message, { color: c.ink, backgroundColor: c.surface }]}>“{message}”</Text> : null}
        <View>
          <Text style={[textStyles.noteStrong, { color: c.ink }]}>{sentToWords(sellers.length)}</Text>
          {sellers.map(({ sellerId, businessName }, index) => (
            <View key={sellerId} style={[styles.shop, index > 0 && { borderTopWidth: 1, borderTopColor: c.line }]}>
              <View style={styles.shopWords}>
                <Text style={[textStyles.rowTitle, { color: c.ink }]}>{businessName}</Text>
                <Text style={[textStyles.note, { color: c.muted }]}>Has your name and number</Text>
              </View>
              <Button
                label="See shop"
                variant="soft"
                size="small"
                accessibilityLabel={`See shop: ${businessName}`}
                onPress={() => router.push(`/shop/${sellerId}`)}
              />
            </View>
          ))}
        </View>
        {/* The product's page is where its other sellers are. A general enquiry has none. */}
        {skuCode ? (
          <Button
            label="Ask another shop"
            variant="secondary"
            size="small"
            isStretched
            accessibilityLabel={`Ask another shop about ${enquiryName(enquiry)}`}
            onPress={() => router.push(`/material/${skuCode}`)}
          />
        ) : null}
      </View>
    </OverlapCard>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: {
    width: 84,
    height: 84,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: { flex: 1, gap: 1 },
  message: { padding: 12, borderRadius: radius.control, borderCurve: 'continuous', overflow: 'hidden' },
  // The button goes under the name when large text needs the width.
  shop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, paddingVertical: 8 },
  shopWords: { flexGrow: 1, flexShrink: 1, flexBasis: 150 },
});
