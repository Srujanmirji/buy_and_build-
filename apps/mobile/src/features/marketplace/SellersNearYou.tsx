import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { RefreshError } from '@/features/estate/RefreshError';
import { SectionTitle } from '@/features/ui/SectionTitle';
import type { EnquireTarget } from './enquiry';
import { ShopCard } from './ShopCard';
import { useNearbySellers } from './useMarketplace';

const SHOWN = 2;

/**
 * The first shops that serve the buyer's pincode, and the way to the rest.
 *
 * It says nothing without a pincode, while it loads, or when nobody delivers
 * there: the materials around it stay, and search says when a product has no seller.
 */
export function SellersNearYou({ pincode, onEnquire }: { pincode: string | null; onEnquire: (target: EnquireTarget) => void }) {
  const { state, retry } = useNearbySellers(pincode);
  if (state.kind !== 'ready' && state.kind !== 'error') return null;
  return (
    <View>
      <SectionTitle title="Shops near you" action={state.kind === 'ready' ? { onPress: () => router.push('/shops') } : undefined} />
      <View style={styles.cards}>
        {state.kind === 'error' ? (
          <RefreshError message={state.error.message} onRetry={retry} />
        ) : (
          state.cards.slice(0, SHOWN).map((seller) => <ShopCard key={seller.id} seller={seller} onEnquire={onEnquire} />)
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ cards: { marginTop: 8, gap: 12 } });
