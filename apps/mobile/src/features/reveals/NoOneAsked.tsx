import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Section, TipCard } from '@/features/estate/post/parts';
import { LinkRows } from '@/features/estate/SellParts';
import { Button } from '@/features/ui/Button';
import { HousePanel } from '@/features/ui/HousePanel';
import { pageEdge } from '@/lib/theme';

/** The leads page before the first one: what will show here, and what brings buyers. */
export function NoOneAsked({ toListings }: { toListings: () => void }) {
  return (
    <View style={styles.page}>
      <HousePanel
        icon="phone"
        title="No one has asked yet"
        message="When a buyer asks for your number or writes to you, they show here with their number, so you can call back."
      >
        <View style={styles.button}>
          <Button label="See my listings" onPress={toListings} />
        </View>
      </HousePanel>
      <Section title="Help buyers find yours">
        <LinkRows
          rows={[
            {
              icon: 'camera',
              title: 'Add more photos',
              value: 'Every room, taken in daylight',
              action: 'Add',
              onPress: toListings,
            },
            {
              icon: 'pencil',
              title: 'Say more about it',
              value: 'Light, water, what is nearby',
              action: 'Write',
              onPress: toListings,
            },
            {
              icon: 'people',
              title: 'Write to a buyer first',
              value: 'See what buyers and tenants need',
              action: 'See',
              onPress: () => router.push('/requirements/board'),
            },
          ]}
        />
      </Section>
      <TipCard icon="lock" title="Your number stays hidden" tone="plain">
        Only a buyer who signs in and asks can see it.
      </TipCard>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: pageEdge, paddingTop: 16, gap: 12 },
  button: { alignSelf: 'center', minWidth: 220 },
});
