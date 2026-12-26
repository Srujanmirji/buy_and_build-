import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { IconRow } from '@/features/catalogue/IconRow';
import { TintCard } from '@/features/catalogue/TintCard';
import { PincodeBox } from '@/features/location/PincodeBox';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { ScreenState } from '@/features/ui/ScreenState';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { isOffline } from '@/lib/network';
import { pageEdge } from '@/lib/theme';

const seeMaterials = () => router.dismissTo('/materials');

/** A shop opened with no pincode: it cannot say what it sells until it knows where. */
export function ShopPincode() {
  return (
    <View style={styles.page}>
      <PincodeBox title="Which pincode is this for?" note="Shops choose the areas they serve. We check if this one comes there." action="Check my area" />
      <OverlapCard>
        <SectionTitle title="Then you can see" variant="heading" />
        <IconRow icon="blocks" title="What this shop has for you" detail="Only things that reach your site" />
        <IconRow icon="rupee" title="Prices" detail="With GST" />
      </OverlapCard>
      <View style={styles.looking}>
        <TintCard title="Just looking?" detail="See materials without a pincode." action={{ label: 'Look around', onPress: seeMaterials }} />
      </View>
    </View>
  );
}

/** The shop could not be loaded: why, and the ways round it. */
export function ShopError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const isUnsent = isOffline(error);
  return (
    <View>
      <ScreenState
        kind={isUnsent ? 'offline' : 'error'}
        title={isUnsent ? 'You seem to be offline' : 'This shop did not open'}
        message={isUnsent ? 'Check your internet, then try again.' : error.message}
        action={{ label: 'Try again', onPress: onRetry }}
        secondaryAction={{ label: 'All shops', onPress: () => router.navigate('/shops') }}
      />
      <View style={styles.page}>
        <SectionTitle title="Need it now?" />
        <OverlapCard>
          <IconRow icon="search" title="See all materials" detail="The same thing may be in another shop" onPress={seeMaterials} />
          <IconRow icon="help" title="Get help" detail="If it keeps happening, tell us" onPress={() => router.push('/support')} isRuled />
        </OverlapCard>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: pageEdge, paddingTop: 12 },
  looking: { marginTop: 12 },
});
