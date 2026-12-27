import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import type { PublicProvider } from '@buybuild/contracts/types';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { providerPlace, tradeNoun, tradePlural } from './providerDisplay';
import { ProviderRow } from './ProviderRow';
import { useDirectoryArea } from './useDirectoryArea';
import { useProviders } from './useProviders';
import type { SendInterest } from './useSendInterest';

const SHOWN = 2;

/** At the foot of a business's page: others of its trade in the buyer's area. Nothing until there are some. */
export function OthersInTrade({
  provider,
  interest,
}: {
  provider: PublicProvider;
  interest: SendInterest;
}) {
  const area = useDirectoryArea();
  const { data } = useProviders({ trade: provider.category, city: area.city }, area.isReady);
  const others = (data?.items ?? [])
    .filter((each) => each.listingCode !== provider.listingCode)
    .slice(0, SHOWN);
  if (others.length === 0) return null;
  const title = `Other ${tradeNoun(provider.category, 2)}`;
  return (
    <View style={styles.all}>
      <SectionTitle
        title={title}
        action={{
          onPress: () =>
            router.push({ pathname: '/trades/[trade]', params: { trade: provider.category } }),
          accessibilityLabel: `See all ${tradePlural(provider.category)}`,
        }}
      />
      {others.map((each, index) => (
        <ProviderRow
          key={each.listingCode}
          provider={each}
          // One on, so the first differs from the picture at the top.
          index={index + 1}
          detail={providerPlace(each)}
          interest={interest}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  all: { marginTop: 12, gap: 12 },
});
