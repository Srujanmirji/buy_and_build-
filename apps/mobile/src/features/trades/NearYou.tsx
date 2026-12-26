import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { tradeAndPlace } from './providerDisplay';
import { openBusiness, ProviderSummary, useIsBeside } from './ProviderRow';
import { useDirectoryArea } from './useDirectoryArea';
import { useProviders } from './useProviders';

/** A few businesses of the person's own area, to go on from a page with nothing on it. Nothing until there are some. */
export function NearYou({ count }: { count: number }) {
  const area = useDirectoryArea();
  const isBeside = useIsBeside();
  const { data } = useProviders({ trade: null, city: area.city }, area.isReady);
  const items = (data?.items ?? []).slice(0, count);
  if (items.length === 0) return null;
  return (
    <View style={styles.all}>
      <SectionTitle
        title={area.city === null ? 'All areas' : 'Near you'}
        action={{
          onPress: () => router.push('/services/search'),
          accessibilityLabel: 'See all businesses',
        }}
      />
      {items.map((provider, index) => (
        <ProviderSummary
          key={provider.listingCode}
          provider={provider}
          index={index}
          detail={tradeAndPlace(provider)}
          onPress={() => openBusiness(provider)}
          action={
            <Button
              label="See"
              accessibilityLabel={`See ${provider.businessName}`}
              variant="soft"
              size="small"
              isStretched={!isBeside}
              onPress={() => openBusiness(provider)}
            />
          }
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ all: { gap: 12 } });
