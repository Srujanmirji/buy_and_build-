import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { PlaceSummaryLink } from '@buybuild/contracts/types';
import { Icon } from '@/features/ui/Icon';
import { Sheet } from '@/features/ui/Sheet';
import { useColors } from '@/lib/useColors';
import { minTouch, textStyles } from '@/lib/theme';

export interface CityPickerProps {
  isVisible: boolean;
  places: readonly PlaceSummaryLink[];
  chosenSlug: string | null;
  onChoose: (slug: string) => void;
  onClose: () => void;
}

/**
 * Choose the city Home is about, from the cities the API lists (busiest
 * first). Localities come with Discover (IOS.md 1.2).
 */
export function CityPicker({ isVisible, places, chosenSlug, onChoose, onClose }: CityPickerProps) {
  const c = useColors();

  return (
    <Sheet isVisible={isVisible} title="Choose a city" onClose={onClose}>
      <View accessibilityRole="radiogroup">
        {places.map((place) => {
          const isChosen = place.slug === chosenSlug;
          return (
            <Pressable
              key={place.slug}
              onPress={() => onChoose(place.slug)}
              accessibilityRole="radio"
              accessibilityState={{ checked: isChosen }}
              style={({ pressed }) => [
                styles.row,
                { borderColor: c.border },
                pressed && { backgroundColor: c.surfaceDim },
              ]}
            >
              <Text style={[textStyles.body, styles.name, { color: c.ink }]}>{place.name}</Text>
              {isChosen ? <Icon name="check" size={20} color={c.actionText} /> : null}
            </Pressable>
          );
        })}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  name: { flex: 1 },
});
