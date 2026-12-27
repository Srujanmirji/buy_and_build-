import { router } from 'expo-router';
import { Text } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import { formatINR, formatPropertyPrice } from '@buybuild/utils/formatters';
import {
  EMI_ASSUMED_ANNUAL_RATE_PERCENT,
  EMI_ASSUMED_YEARS,
  estimateEmi,
} from '@buybuild/utils/loan';
import { pageTitle } from '@/features/estate/detail/detailModel';
import { Section } from '@/features/estate/detail/parts';
import { FactRows } from '@/features/ui/FactRows';
import { TextLink } from '@/features/ui/TextLink';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/**
 * The monthly loan estimate on a home for sale, and the way into the
 * calculator. It shows for what the website estimates (`estimateEmi`), with
 * every assumption beside the figure, so it cannot be read as an offer.
 */
export function EmiCard({ listing }: { listing: PublicListing }) {
  const c = useColors();
  const isForSale = listing.purpose === 'sale' && listing.isAvailable;
  const estimate = isForSale ? estimateEmi(listing.salePricePaise, listing.propertyType) : null;
  if (!estimate || !listing.salePricePaise) return null;

  const price = listing.salePricePaise;
  const open = () =>
    router.push({
      pathname: '/properties/loan',
      params: {
        price: String(price),
        home: `${pageTitle(listing)}, ${formatPropertyPrice(price)}`,
      },
    });

  return (
    <Section title="Monthly loan cost">
      <FactRows
        facts={[
          {
            label: `Loan, ${Math.round(estimate.loanToValue * 100)}% of the price`,
            value: formatPropertyPrice(estimate.loanPaise),
          },
          {
            label: `${EMI_ASSUMED_YEARS} years at ${EMI_ASSUMED_ANNUAL_RATE_PERCENT}%`,
            value: `${formatINR(estimate.emiPaise)} a month`,
          },
        ]}
      />
      <Text style={[textStyles.note, { color: c.muted }]}>An estimate, not an offer.</Text>
      <TextLink
        label="Change the numbers"
        accessibilityHint="Opens the loan calculator"
        onPress={open}
      />
    </Section>
  );
}
