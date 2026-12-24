import { router } from 'expo-router';
import type { PublicProvider } from '@buybuild/contracts/types';
import { MediaRow } from '@/features/ui/MediaRow';
import { providerFacts, providerPlace, tradeLabel } from './providerDisplay';
import { tradeRowPhoto } from './tradePhotos';

interface ProviderRowProps {
  provider: PublicProvider;
  /** Its place in the list: neighbours of one trade get different photos of that trade. */
  index: number;
  /** "Architect, Keshwapur" where trades are mixed, "Navanagar, Hubballi" where the trade is known. */
  detail: string;
}

/** One business in a list. The photo is of the trade, not of the business. */
export function ProviderRow({ provider, index, detail }: ProviderRowProps) {
  const facts = providerFacts(provider);
  return (
    <MediaRow
      photo={tradeRowPhoto(provider.category, index)}
      title={provider.businessName}
      detail={detail}
      caption={facts.join(' · ')}
      accessibilityLabel={providerSpoken(provider)}
      onPress={() => router.push(`/services/${provider.listingCode}`)}
    />
  );
}

/** What a card says to a screen reader: the trade is often only in the photo or the heading. */
export function providerSpoken(provider: PublicProvider): string {
  return [provider.businessName, tradeLabel(provider.category), providerPlace(provider), ...providerFacts(provider)].join(', ');
}
