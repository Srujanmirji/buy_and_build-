import { StyleSheet, Text, View } from 'react-native';
import { dealSearch, type ListingDeal } from '@/features/estate/deals';
import { useListings } from '@/features/estate/useListings';
import { TextLink } from '@/features/ui/TextLink';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { noHomesLine } from './city';

export interface NoHomesProps {
  deal: ListingDeal;
  cityName: string;
  onPickCity: () => void;
}

/**
 * Says when the chosen city has nothing for this deal, so Discover's ways in
 * do not promise homes that are not there. Silent until the search answers 0.
 */
export function NoHomes({ deal, cityName, onPickCity }: NoHomesProps) {
  const c = useColors();
  const { purpose, filters } = dealSearch(deal, cityName);
  const search = useListings(purpose, filters);
  if (search.data?.total !== 0) return null;

  return (
    <View accessibilityLiveRegion="polite" style={styles.notice}>
      <Text style={[textStyles.body, { color: c.ink }]}>{noHomesLine(deal, cityName)}</Text>
      <TextLink label="Choose another city" variant="strong" onPress={onPickCity} />
    </View>
  );
}

const styles = StyleSheet.create({
  notice: { marginTop: 24, alignItems: 'flex-start' },
});
