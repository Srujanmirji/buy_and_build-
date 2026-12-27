import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { RadioMark } from '@/features/reveals/CardParts';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { SearchPill } from '@/features/ui/SearchPill';
import { Sheet } from '@/features/ui/Sheet';
import { TextLink } from '@/features/ui/TextLink';
import { OFFLINE_MESSAGE } from '@/lib/network';
import { pageEdge, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { cityDetail, isSameCity, type ChosenCity, type CityOption } from './city';
import { useCitySearch } from './useCitySearch';

export interface CityPickerProps {
  isVisible: boolean;
  chosen: ChosenCity;
  onChoose: (city: ChosenCity) => void;
  onClose: () => void;
}

/** Choose the city Home and Discover are about: a popular one, or any city in India by search. */
export function CityPicker({ isVisible, chosen, onChoose, onClose }: CityPickerProps) {
  const search = useCitySearch();
  // Tapped but not shown yet; null is the city already chosen.
  const [picked, setPicked] = useState<ChosenCity | null>(null);
  const city = picked ?? chosen;
  const reset = () => {
    search.setQuery('');
    setPicked(null);
  };
  const close = () => {
    reset();
    onClose();
  };
  const rows = (cities: readonly CityOption[], label: string) => (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.tiles}>
      {cities.map((each) => (
        <CityTile
          key={`${each.name}|${each.state}`}
          city={each}
          isSelected={isSameCity(each, city)}
          onPress={() => setPicked(each)}
        />
      ))}
    </View>
  );

  return (
    <Sheet
      isVisible={isVisible}
      title="Which city?"
      onClose={close}
      footer={
        <Button
          label={`Show ${city.name}`}
          onPress={() => {
            reset();
            onChoose(city);
          }}
        />
      }
    >
      <SearchPill
        value={search.query}
        onChangeText={search.setQuery}
        placeholder="City name or pincode"
        maxLength={80}
      />
      {search.status === 'idle' ? <Popular search={search} rows={rows} /> : null}
      {search.status === 'loading' ? (
        <ActivityIndicator accessibilityLabel="Searching cities" />
      ) : null}
      {search.status === 'results' ? rows(search.results, 'Cities found') : null}
      {search.status === 'empty' ? (
        <Message
          words={`No city found for “${search.query.trim()}”. Check the spelling or type a pincode.`}
        />
      ) : null}
      {search.status === 'error' ? (
        <Message words="Couldn’t search cities." onRetry={search.retry} />
      ) : null}
      {search.status === 'offline' ? (
        <Message words={OFFLINE_MESSAGE} onRetry={search.retry} />
      ) : null}
    </Sheet>
  );
}

function Popular({
  search,
  rows,
}: {
  search: ReturnType<typeof useCitySearch>;
  rows: (cities: readonly CityOption[], label: string) => React.ReactNode;
}) {
  const c = useColors();
  if (search.isLoadingPopular)
    return <ActivityIndicator accessibilityLabel="Loading popular cities" />;
  return (
    <>
      {search.hasPopularFailed ? (
        <Message words="Couldn’t load popular cities." onRetry={search.retryPopular} />
      ) : null}
      {search.popular.length > 0 ? (
        <Text style={[textStyles.rowTitle, { color: c.ink }]}>Popular cities</Text>
      ) : null}
      {rows(search.popular, 'Popular cities')}
    </>
  );
}

function Message({ words, onRetry }: { words: string; onRetry?: () => void }) {
  const c = useColors();
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.message}>
      <Text style={[textStyles.body, { color: c.ink }]}>{words}</Text>
      {onRetry ? <TextLink label="Try again" variant="strong" onPress={onRetry} /> : null}
    </View>
  );
}

/** A city in a white box, two to a row, a pin above its name, and whether it is the one chosen. */
function CityTile({
  city,
  isSelected,
  onPress,
}: {
  city: CityOption;
  isSelected: boolean;
  onPress: () => void;
}) {
  const c = useColors();
  const { width, fontScale } = useWindowDimensions();
  const detail = cityDetail(city);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={[city.name, detail].filter(Boolean).join(', ')}
      accessibilityState={{ checked: isSelected }}
      style={({ pressed }) => [
        styles.tile,
        {
          width: Math.floor((width - pageEdge * 2 - TILE_GAP) / 2),
          backgroundColor: isSelected ? c.tint : c.page,
          borderColor: isSelected ? c.accent : c.page,
        },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.marks}>
        <Icon name="pin" size={24} color={c.accent} />
        <RadioMark isOn={isSelected} />
      </View>
      <View>
        {/* One line for one word, so a long name shrinks to fit instead of splitting. */}
        <Text
          style={[textStyles.rowTitle, { color: c.ink }]}
          numberOfLines={city.name.includes(' ') ? 2 : 1}
          adjustsFontSizeToFit
          // The floor is a share of the enlarged text, so it falls as the phone's text size grows.
          minimumFontScale={NAME_MIN_SCALE / Math.max(1, fontScale)}
        >
          {city.name}
        </Text>
        {detail ? (
          <Text style={[textStyles.caption, { color: isSelected ? c.ink : c.muted }]}>
            {detail}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const TILE_GAP = 10;
/** "Thiruvananthapuram" on a 360 wide phone needs about 0.64 of the drawn size. */
const NAME_MIN_SCALE = 0.6;

const styles = StyleSheet.create({
  message: { alignItems: 'flex-start' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: TILE_GAP },
  tile: {
    minHeight: 92 * scale,
    padding: 12,
    gap: 8,
    justifyContent: 'space-between',
    borderWidth: 1.5,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  marks: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  pressed: { transform: [{ scale: 0.97 }] },
});
