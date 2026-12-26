import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { IconRow } from '@/features/catalogue/IconRow';
import { Button } from '@/features/ui/Button';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { shopCount } from './productWords';
import { useNearbySellers } from './useMarketplace';

const OTHERS = 3;

interface ShopHeaderProps {
  name: string;
  total: number;
  pincode: string;
  onEnquire: () => void;
}

/**
 * The seller's name, how much reaches the buyer, and Enquire. With nothing
 * listed, `NothingListed` has the button.
 *
 * No "Verified seller" badge: the shop's answer does not say whether it is.
 */
export function ShopHeader({ name, total, pincode, onEnquire }: ShopHeaderProps) {
  return (
    <ScreenHeader leading="back" title={name} subtitle={shopCount(total, pincode)}>
      {/* The section's own orange would be lost on the bar. */}
      {total > 0 ? <Button label="Enquire with this shop" variant="dark" onPress={onEnquire} /> : null}
    </ScreenHeader>
  );
}

interface NothingListedProps {
  sellerId: string;
  pincode: string;
  onEnquire: () => void;
  onChangePincode: () => void;
}

/** Nothing for this pincode: say so, and where to go instead. */
export function NothingListed({ sellerId, pincode, onEnquire, onChangePincode }: NothingListedProps) {
  const { state } = useNearbySellers(pincode);
  const others = state.kind === 'ready' ? state.cards.filter((seller) => seller.id !== sellerId).slice(0, OTHERS) : [];
  return (
    <View>
      <ScreenState
        kind="empty"
        icon="blocks"
        title="Nothing for your pincode"
        message={`This shop lists nothing that reaches ${pincode} yet. You can still ask them.`}
        action={{ label: 'Enquire with this shop', onPress: onEnquire }}
      />
      <OverlapCard>
        <IconRow icon="pin" title={`Your pincode is ${pincode}`} detail="Try another site" onPress={onChangePincode} />
        <IconRow icon="grid" title="See all materials" onPress={() => router.dismissTo('/materials')} isRuled />
      </OverlapCard>
      {others.length > 0 ? (
        <View style={styles.others}>
          <SectionTitle title="Shops that do reach you" />
          <OverlapCard>
            {others.map(({ id, name, categories }, index) => (
              <IconRow
                key={id}
                icon="shop"
                title={name}
                detail={categories.map((each) => each.name).join(', ') || undefined}
                right={
                  <Button label="Open" variant="soft" size="small" accessibilityLabel={`Open ${name}`} onPress={() => router.push(`/shop/${id}`)} />
                }
                isRuled={index > 0}
              />
            ))}
          </OverlapCard>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ others: { marginTop: 20 } });
