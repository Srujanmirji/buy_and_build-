import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { MyMaterialEnquiry } from '@buybuild/contracts/types';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { Photo } from '@/features/ui/Photo';
import { PlainBag } from '@/features/ui/PlainBag';
import { ASSET_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { radius, stackFromScale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { enquiryWhen } from '../seller/enquiries';
import { askedLine, enquiryName, isBaggedCement, sendSummary, sentToWords } from './myEnquiries';

/** What one press of Send asked for, then the shops it went to. */
export function SentCard({ rows }: { rows: [MyMaterialEnquiry, ...MyMaterialEnquiry[]] }) {
  return rows.length === 1 ? <OneProduct enquiry={rows[0]} /> : <SeveralProducts rows={rows} />;
}

function SeveralProducts({ rows }: { rows: [MyMaterialEnquiry, ...MyMaterialEnquiry[]] }) {
  const c = useColors();
  const [first] = rows;
  const { shops, products } = sendSummary(rows);
  return (
    <OverlapCard>
      <View style={styles.card}>
        <View>
          <Text style={[textStyles.note, { color: c.muted }]}>{enquiryWhen(first.createdAt, new Date())}</Text>
          <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
            {`${products.length} products`}
          </Text>
          <Text style={[textStyles.body, { color: c.ink }]}>{`For ${first.pincode}`}</Text>
        </View>
        <Note text={first.message} />
        <View>
          {products.map(({ id, skuCode, name, amount, onlyShops }, index) => (
            // The product's page is where its other shops are, as "Ask another shop" does on a single one.
            <Pressable
              key={id}
              disabled={!skuCode}
              onPress={() => router.push(`/material/${skuCode}`)}
              accessibilityRole={skuCode ? 'button' : 'text'}
              accessibilityLabel={[name, amount, onlyShops && `Only to ${onlyShops}`].filter(Boolean).join(', ')}
              accessibilityHint={skuCode ? 'Opens it, where you can ask another shop' : undefined}
              style={({ pressed }) => [
                styles.productRow,
                index > 0 && { borderTopWidth: 1, borderTopColor: c.line },
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.words}>
                <Text style={[textStyles.rowTitle, { color: c.ink }]}>{name}</Text>
                {amount ? <Text style={[textStyles.body, { color: c.ink }]}>{amount}</Text> : null}
                {onlyShops ? <Text style={[textStyles.note, { color: c.muted }]}>{`Only to ${onlyShops}`}</Text> : null}
              </View>
              {skuCode ? <Icon name="chevronRight" size={18} color={c.muted} /> : null}
            </Pressable>
          ))}
        </View>
        <Shops shops={shops} />
      </View>
    </OverlapCard>
  );
}

/** The buyer's own words, as plain text. */
function Note({ text }: { text: string | null }) {
  const c = useColors();
  return text ? <Text style={[textStyles.body, styles.message, { color: c.ink, backgroundColor: c.surface }]}>“{text}”</Text> : null;
}

function Shops({ shops }: { shops: MyMaterialEnquiry['sellers'] }) {
  const c = useColors();
  // With large text the button goes under the name: beside it, it breaks the name mid-word.
  const isStacked = useWindowDimensions().fontScale > stackFromScale;
  return (
    <View>
      <Text style={[textStyles.noteStrong, { color: c.ink }]}>{sentToWords(shops.length)}</Text>
      {shops.map(({ sellerId, businessName }, index) => (
        <View key={sellerId} style={[styles.shop, isStacked && styles.column, index > 0 && { borderTopWidth: 1, borderTopColor: c.line }]}>
          <View style={!isStacked && styles.shopWords}>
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
  );
}

/** A single product, with its photo. */
function OneProduct({ enquiry }: { enquiry: MyMaterialEnquiry }) {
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
        <Note text={message} />
        <Shops shops={sellers} />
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
  productRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  pressed: { opacity: 0.6 },
  message: { padding: 12, borderRadius: radius.control, borderCurve: 'continuous', overflow: 'hidden' },
  shop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, paddingVertical: 8 },
  column: { flexDirection: 'column', flexWrap: 'nowrap', alignItems: 'flex-start' },
  shopWords: { flexGrow: 1, flexShrink: 1, flexBasis: 150 },
});
