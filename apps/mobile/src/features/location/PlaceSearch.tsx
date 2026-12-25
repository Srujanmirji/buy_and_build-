import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/features/ui/Icon';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { SearchPill } from '@/features/ui/SearchPill';
import { TextLink } from '@/features/ui/TextLink';
import { radius, textStyles } from '@/lib/theme';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import type { PlaceRow } from './places';
import { usePlaceSearch } from './usePlaceSearch';

interface PlaceSearchProps {
  selected: PlaceRow | null;
  /** An area or a typed pincode; null once the words change. */
  onSelect: (place: PlaceRow | null) => void;
  /** A whole city, which still needs its own pincode. */
  onWholeCity: (place: PlaceRow) => void;
}

const WORDS = {
  empty: 'No matching place. Check the spelling, or try the pincode.',
  error: 'Couldn’t search places.',
  offline: 'You’re offline. Check your connection and try again.',
} as const;

/** Finds a pincode by the name of a city or area. */
export function PlaceSearch({ selected, onSelect, onWholeCity }: PlaceSearchProps) {
  const c = useColors();
  const { query, setQuery, status, rows, retry } = usePlaceSearch();
  const problem =
    status === 'empty' || status === 'error' || status === 'offline' ? WORDS[status] : '';
  useAnnounce(problem);
  const cities = rows.filter((row) => row.isWholeCity);
  const places = rows.filter((row) => !row.isWholeCity);

  return (
    <View style={styles.search}>
      <Text style={[textStyles.body, { color: c.ink }]}>
        Sellers and prices are shown for one pincode.
      </Text>
      <SearchPill
        placeholder="City, area or pincode"
        value={query}
        onChangeText={(next) => {
          setQuery(next);
          onSelect(null);
        }}
        autoFocus
        maxLength={80}
      />
      {status === 'loading' ? (
        <LoadingSkeleton label="Searching places" variant="row" count={2} />
      ) : null}
      {problem ? (
        <View>
          <Text style={[textStyles.note, { color: c.ink }]} accessibilityLiveRegion="polite">
            {problem}
          </Text>
          {status === 'empty' ? null : (
            <TextLink label="Try again" variant="strong" onPress={retry} />
          )}
        </View>
      ) : null}
      {rows.length > 0 ? (
        <View style={styles.list}>
          <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
            Matching places
          </Text>
          {cities.map((city) => (
            <Row key={city.key} place={city} onPress={() => onWholeCity(city)} />
          ))}
          <View
            style={styles.list}
            accessibilityRole="radiogroup"
            accessibilityLabel="Matching places"
          >
            {places.map((place) => (
              <Row
                key={place.key}
                place={place}
                isSelected={selected?.key === place.key}
                onPress={() => onSelect(place)}
              />
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** An area is picked, with its pincode large; a city opens the box for its own. */
function Row({
  place,
  isSelected = false,
  onPress,
}: {
  place: PlaceRow;
  isSelected?: boolean;
  onPress: () => void;
}) {
  const c = useColors();
  const { name, detail, pincode, isWholeCity } = place;
  const second = isWholeCity ? `${detail}, many pincodes` : detail;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={isWholeCity ? 'button' : 'radio'}
      accessibilityState={isWholeCity ? undefined : { checked: isSelected }}
      accessibilityLabel={
        isWholeCity ? `${name}, ${second}` : `${name}, ${second}, pincode ${pincode}`
      }
      style={({ pressed }) => [
        styles.row,
        isSelected
          ? { borderColor: c.ink, backgroundColor: c.materials }
          : { borderColor: c.controlLine, backgroundColor: c.page },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.words}>
        <Text style={[textStyles.label, { color: c.ink }]}>{name}</Text>
        {/* Grey on the amber of a chosen row is too faint. */}
        <Text style={[textStyles.note, { color: isSelected ? c.ink : c.muted }]}>{second}</Text>
      </View>
      {isWholeCity ? (
        <Icon name="chevronRight" size={20} color={c.ink} />
      ) : (
        <Text style={[isSelected ? textStyles.pageTitle : textStyles.heading, { color: c.ink }]}>
          {pincode}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  search: { gap: 16 },
  list: { gap: 8 },
  row: {
    minHeight: 72,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderWidth: 1.5,
    borderRadius: radius.tile,
    borderCurve: 'continuous',
    flexDirection: 'row',
    // With large text the pincode goes under the name.
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  words: { flexShrink: 1 },
  pressed: { opacity: 0.75 },
});
