import { StyleSheet, View } from 'react-native';
import type { PlaceSummaryLink } from '@buybuild/contracts/types';
import { RadioRow } from '@/features/ui/RadioRow';
import { Sheet } from '@/features/ui/Sheet';

export interface CityPickerProps {
  isVisible: boolean;
  places: readonly PlaceSummaryLink[];
  chosenSlug: string | null;
  onChoose: (slug: string) => void;
  onClose: () => void;
}

/** Choose the city Home and Discover are about, from the cities the API lists (busiest first). */
export function CityPicker({ isVisible, places, chosenSlug, onChoose, onClose }: CityPickerProps) {
  return (
    <Sheet isVisible={isVisible} title="Choose a city" onClose={onClose}>
      <View accessibilityRole="radiogroup" accessibilityLabel="City" style={styles.list}>
        {places.map((place) => (
          <RadioRow
            key={place.slug}
            label={place.name}
            isSelected={place.slug === chosenSlug}
            onSelect={() => onChoose(place.slug)}
          />
        ))}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  // The design leaves 4 above the list and 56 below it; the sheet gives 8 and 48.
  list: { marginTop: -4, marginBottom: 8 },
});
