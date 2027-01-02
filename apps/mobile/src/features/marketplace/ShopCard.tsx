import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { MaterialPhoto } from '@/features/catalogue/MaterialPhoto';
import { Badge } from '@/features/ui/Badge';
import { Button } from '@/features/ui/Button';
import { radius, scale, stackFromScale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { EnquireTarget } from './enquiry';
import { MATERIALS_ORDERING } from './materialsOrdering';
import type { NearbySellerCard } from './nearbySellers';

const PHOTO = 84 * scale;

/** A shop that serves the buyer: its name, a few things it sells with their prices, and the two ways in. */
export function ShopCard({ seller, onEnquire }: { seller: NearbySellerCard; onEnquire: (target: EnquireTarget) => void }) {
  const c = useColors();
  const isStacked = useWindowDimensions().fontScale > stackFromScale;
  const sells = seller.categories.map((each) => each.name).join(', ');
  return (
    <View style={[styles.card, { backgroundColor: c.page }]}>
      <View style={[styles.head, isStacked && styles.column]}>
        <View style={!isStacked && styles.words}>
          <Text accessibilityRole="header" style={[textStyles.heading, { color: c.ink }]}>
            {seller.name}
          </Text>
          {sells ? <Text style={[textStyles.note, { color: c.muted }]}>{sells}</Text> : null}
        </View>
        <Badge label={seller.countLabel} tone="tint" />
      </View>
      {seller.products.length > 0 ? (
        <View style={styles.photos}>
          {seller.products.map(({ skuCode, category, imageUrl }) => (
            <View key={skuCode} style={styles.photo}>
              <MaterialPhoto category={category} imageUrl={imageUrl} height={PHOTO} />
            </View>
          ))}
        </View>
      ) : null}
      <View>
        {seller.products.map(({ skuCode, name, price, caption }) => (
          <Pressable
            key={skuCode}
            onPress={() => router.push(`/material/${skuCode}`)}
            accessibilityRole="button"
            accessibilityLabel={[name, price, caption].filter(Boolean).join(', ')}
            style={({ pressed }) => [styles.product, isStacked && styles.column, pressed && styles.pressed]}
          >
            <View style={!isStacked && styles.words}>
              <Text style={[textStyles.body, { color: c.ink }]}>{name}</Text>
              {caption ? <Text style={[textStyles.note, { color: c.muted }]}>{caption}</Text> : null}
            </View>
            <Text style={[textStyles.rowTitle, { color: c.ink }]}>{price}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.buttons}>
        {MATERIALS_ORDERING ? null : (
          <View style={styles.button}>
            <Button
              label="Enquire"
              variant="secondary"
              size="small"
              isStretched
              onPress={() => onEnquire({ seller: { id: seller.id, businessName: seller.name } })}
              accessibilityLabel={`Enquire with ${seller.name}`}
            />
          </View>
        )}
        <View style={styles.button}>
          <Button
            label="See shop"
            variant="soft"
            size="small"
            isStretched
            onPress={() => router.push(`/shop/${seller.id}`)}
            accessibilityLabel={`See all ${seller.countLabel} from ${seller.name}`}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 14, gap: 12, borderRadius: radius.card, borderCurve: 'continuous' },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  words: { flexGrow: 1, flexShrink: 1, flexBasis: 150 },
  // Large text: a plain column. In a wrapping row, words that both grow and shrink start at no width,
  // so the row never breaks and the name is split beside what follows it.
  column: { flexDirection: 'column', flexWrap: 'nowrap', alignItems: 'flex-start' },
  photos: { flexDirection: 'row', gap: 8 },
  photo: { flex: 1, height: PHOTO, borderRadius: radius.control, borderCurve: 'continuous', overflow: 'hidden' },
  product: { minHeight: 48, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 2, paddingVertical: 4 },
  buttons: { flexDirection: 'row', gap: 8 },
  button: { flex: 1 },
  pressed: { opacity: 0.75 },
});
