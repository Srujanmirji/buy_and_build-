import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import type { EnquireTarget } from '@/features/marketplace/enquiry';
import { goToSection } from '@/features/navigation/goToSection';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { ShownCategory } from './categoryList';
import { GroupTiles } from './GroupTiles';
import type { ShelfCard } from './grouping';
import { IconRow } from './IconRow';
import { openMaterialSearch } from './openMaterialSearch';
import { ShelfWide } from './ShelfCards';

const STEPS = ['Compare prices from shops near you', 'Send an enquiry to the one you like', 'Settle the price with the shop directly'];

/** "Stack it up": the groups people start with, and the way to all of them. */
export function HomeGroups({ groups }: { groups: readonly ShownCategory[] }) {
  return (
    <View>
      <SectionTitle title="Stack it up" action={{ label: 'All groups', onPress: () => router.navigate('/categories') }} />
      <View style={styles.tiles}>
        <GroupTiles groups={groups} onOpen={(category) => openMaterialSearch('shop', { category })} />
      </View>
    </View>
  );
}

/** One cement large, and every shop's price for the rest behind the link. */
export function CementPrices({ card, pincode, onEnquire }: { card: ShelfCard; pincode: string; onEnquire: (target: EnquireTarget) => void }) {
  return (
    <View>
      <SectionTitle
        title="Buying cement?"
        action={{ label: 'Compare prices', accessibilityLabel: 'Compare cement prices', onPress: () => openMaterialSearch('shop', { category: 'cement' }) }}
      />
      <View style={styles.tiles}>
        <ShelfWide card={card} pincode={pincode} onEnquire={onEnquire} />
      </View>
    </View>
  );
}

/** Shown while there is no pincode: why the home asks for one. */
export function WhyPincode() {
  return (
    <OverlapCard>
      <SectionTitle title="What your pincode tells us" variant="heading" />
      <IconRow icon="shop" title="Which shops reach you" detail="Each shop picks the areas it serves" />
      <IconRow icon="rupee" title="The right price" detail="You see what those shops ask, GST included" />
    </OverlapCard>
  );
}

/** "How it works": the three steps from a price to a deal. */
export function HowItWorks() {
  const c = useColors();
  return (
    <OverlapCard>
      <SectionTitle title="How it works" variant="heading" />
      {STEPS.map((step, index) => (
        <View key={step} accessible style={styles.step}>
          <View style={[styles.number, { backgroundColor: c.tint }]}>
            <Text style={[textStyles.rowTitle, { color: c.ink }]}>{index + 1}</Text>
          </View>
          <Text style={[textStyles.body, styles.words, { color: c.ink }]}>{step}</Text>
        </View>
      ))}
    </OverlapCard>
  );
}

/** The way to the other two sections. */
export function HomeOrHand({ title = 'Need a home or a hand?' }: { title?: string }) {
  return (
    <View>
      <SectionTitle title={title} />
      <OverlapCard>
        <IconRow icon="wrench" title="Services" detail="Find a trade nearby" onPress={() => goToSection('materials', 'services')} />
        <IconRow icon="home" title="Homes" detail="Buy or rent nearby" onPress={() => goToSection('materials', 'properties')} isRuled />
      </OverlapCard>
    </View>
  );
}

const styles = StyleSheet.create({
  tiles: { marginTop: 8 },
  step: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  number: { minWidth: 36, minHeight: 36, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1 },
});
