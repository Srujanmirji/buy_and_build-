import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatINR } from '@buybuild/utils/formatters';
import { useLocation } from '@/features/location/locationStore';
import { Chip } from '@/features/ui/Chip';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { TextLink } from '@/features/ui/TextLink';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { SELLER_SORTS, dispatchText, sortSellers, stockText, withGstPaise, type SellerSort } from './sellerOffers';
import { useSellersStocking } from './useMarketplace';

interface CompareSellersProps {
  skuCode: string;
  unit: string;
  gstRateBp: number;
  /** An enquiry to that seller alone. */
  onEnquire: (sellerId: string) => void;
}

/**
 * What the short seller list leaves out: how much each has, how soon they
 * dispatch, the order to compare them in, and asking just one. Not drawn in the
 * design, so it sits under everything that is.
 */
export function CompareSellers({ skuCode, unit, gstRateBp, onEnquire }: CompareSellersProps) {
  const c = useColors();
  const { pincode } = useLocation();
  const { data } = useSellersStocking(skuCode, pincode);
  const [sort, setSort] = useState<SellerSort>('price_asc');
  const sellers = data?.items ?? [];
  if (sellers.length === 0) return null;

  return (
    <View style={styles.section}>
      <SectionTitle title="Stock and dispatch" />
      {sellers.length > 1 ? (
        <View style={styles.chips} role="group" accessibilityLabel="Sort sellers">
          {SELLER_SORTS.map(({ value, label }) => (
            <Chip key={value} label={label} isSelected={sort === value} onPress={() => setSort(value)} />
          ))}
        </View>
      ) : null}
      <View style={styles.sellers}>
        {sortSellers(sellers, sort).map((seller) => (
          <View key={seller.id}>
            <Text style={[textStyles.heading, { color: c.ink }]}>{seller.businessName}</Text>
            <Text style={[textStyles.body, { color: c.muted }]}>
              {[
                seller.pricePaise != null ? formatINR(withGstPaise(seller.pricePaise, gstRateBp)) : null,
                stockText(seller, unit),
                dispatchText(seller.dispatchDays),
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
            <TextLink
              label="Enquire with this seller"
              accessibilityLabel={`Enquire with ${seller.businessName}`}
              onPress={() => onEnquire(seller.id)}
            />
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 52 },
  chips: { marginTop: 16, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sellers: { marginTop: 20, gap: 12 },
});
