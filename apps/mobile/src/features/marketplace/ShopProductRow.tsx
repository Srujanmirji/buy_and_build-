import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { PriceRange } from '@buybuild/contracts/types';
import { Button } from '@/features/ui/Button';
import { ASSET_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
import { rangeLabel } from './enquiry';

export interface ShopProductRowProps {
  name: string;
  brandName: string;
  unit: string;
  imageUrl?: string | null;
  /** Null when nobody near the buyer sells it: no figure is better than an invented one. */
  priceRange: PriceRange | null | undefined;
  /** "2 sellers near you", "Out of stock". */
  note?: string;
  /** False when the price is our own and no seller is attached. A seller's own page leaves it out. */
  hasSeller?: boolean;
  isDimmed?: boolean;
  /** For a product with options: how many more sizes or grades this card stands for. */
  moreOptions?: number;
  onOpen?: () => void;
  /** Left out where no seller near the buyer has it: there is nobody to ask. */
  onEnquire?: () => void;
}

/**
 * A product as a row: picture, brand and name, its price range with GST, and
 * Enquire now. The same row on the Materials home and on a seller's page, as
 * on the website, so a product reads the same wherever it turns up.
 */
export function ShopProductRow({
  name,
  brandName,
  unit,
  imageUrl,
  priceRange,
  note,
  hasSeller = true,
  isDimmed = false,
  moreOptions = 0,
  onOpen,
  onEnquire,
}: ShopProductRowProps) {
  const c = useColors();
  const uri = imageUri(imageUrl, ASSET_BASE_URL);

  return (
    <View
      style={[
        styles.row,
        { backgroundColor: c.surface, borderColor: c.border },
        isDimmed && styles.dimmed,
      ]}
    >
      <Pressable
        onPress={onOpen}
        disabled={!onOpen}
        accessibilityRole={onOpen ? 'button' : undefined}
        accessibilityLabel={onOpen ? `${name}, ${brandName}` : undefined}
        style={({ pressed }) => [styles.top, pressed && onOpen ? { opacity: 0.7 } : null]}
      >
        {uri ? (
          <Image
            source={{ uri }}
            style={[styles.thumb, { backgroundColor: c.surfaceDim }]}
            resizeMode="cover"
          />
        ) : (
          <View
            style={[
              styles.thumb,
              { backgroundColor: c.surfaceDim, borderColor: c.border, borderWidth: 1 },
            ]}
          />
        )}
        <View style={styles.body}>
          <Text style={[textStyles.caption, styles.brand, { color: c.muted }]}>{brandName}</Text>
          <Text style={[textStyles.headline, { color: c.ink }]} numberOfLines={2}>
            {name}
          </Text>
          {moreOptions > 0 ? (
            <Text style={[textStyles.caption, { color: c.actionText }]}>
              +{moreOptions} more · {moreOptions + 1} options
            </Text>
          ) : null}
          <Text style={[textStyles.headline, { color: c.ink }]}>
            {priceRange ? rangeLabel(priceRange, unit) : 'Price on request'}
          </Text>
          {priceRange ? (
            <Text style={[textStyles.caption, { color: c.muted }]}>
              {hasSeller ? 'Estimated range from sellers near you' : 'Estimated price'}
            </Text>
          ) : null}
          {note ? <Text style={[textStyles.caption, { color: c.muted }]}>{note}</Text> : null}
        </View>
      </Pressable>
      {onEnquire ? <Button label="Enquire now" onPress={onEnquire} variant="secondary" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { borderWidth: 1, borderRadius: radius.card, padding: 12, gap: 10 },
  dimmed: { opacity: 0.6 },
  top: { flexDirection: 'row', gap: 12 },
  thumb: { width: 64, height: 64, borderRadius: radius.control },
  body: { flex: 1, gap: 2 },
  brand: { textTransform: 'uppercase' },
});
