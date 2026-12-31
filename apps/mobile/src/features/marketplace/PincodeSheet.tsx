import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { PincodePlace } from '@buybuild/contracts/types';
import { NoteCard } from '@/features/account/NoteCard';
import { lookupPincode } from '@/features/estate/estate.client';
import { useLocation } from '@/features/location/locationStore';
import { PlaceSearch } from '@/features/location/PlaceSearch';
import type { PlaceRow } from '@/features/location/places';
import { pincodeWhy, siteNote } from '@/features/trades/providerSearch';
import { Button } from '@/features/ui/Button';
import { Sheet } from '@/features/ui/Sheet';
import { TextField } from '@/features/ui/TextField';
import { TextLink } from '@/features/ui/TextLink';
import { textStyles } from '@/lib/theme';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';

interface PincodeSheetProps {
  isVisible: boolean;
  onClose: () => void;
  /** When what comes next needs the pincode, instead of closing. */
  onChosen?: () => void;
}

/**
 * Which pincode the sellers and prices are for. Sellers register the areas
 * they serve, so this decides what a buyer sees at all.
 */
export function PincodeSheet({ isVisible, onClose, onChosen = onClose }: PincodeSheetProps) {
  // Mounted when opened, so it always starts from the pincode in use.
  return isVisible ? <PincodeForm onClose={onClose} onChosen={onChosen} /> : null;
}

/** "Hubli, Dharwad district", or the district alone where the city has its name or none. */
function placeWords({ city, district }: PincodePlace): string {
  return city && city !== district ? `${city}, ${district} district` : `${district} district`;
}

function PincodeForm({ onClose, onChosen }: { onClose: () => void; onChosen: () => void }) {
  const c = useColors();
  const { pincode, isFromAccount, setPincode } = useLocation();
  const [draft, setDraft] = useState(pincode ?? '');
  const why = pincodeWhy(draft, 'Show shops');
  const isReady = why === '';

  // Only says the place is right; an unknown pincode is still accepted.
  const place = useQuery({
    queryKey: ['pincode-place', draft],
    queryFn: ({ signal }) => lookupPincode(draft, signal),
    enabled: isReady,
    retry: false,
  }).data;
  const placeName = place ? placeWords(place) : '';
  useAnnounce(placeName);

  const [isFinding, setFinding] = useState(false);
  const [found, setFound] = useState<PlaceRow | null>(null);
  // The city picked in the search, whose own pincode is still to be typed.
  const [city, setCity] = useState<PlaceRow | null>(null);

  const choose = (next: string | null) => {
    setPincode(next);
    onChosen();
  };
  const find = () => {
    setFound(null);
    setFinding(true);
  };
  const typeDigits = (inCity: PlaceRow | null) => {
    if (inCity) setDraft('');
    setCity(inCity);
    setFinding(false);
  };

  if (isFinding) {
    const whyFind = found ? '' : 'Pick an area to use Show shops.';
    return (
      <Sheet
        isVisible
        title="Find your pincode"
        onClose={onClose}
        onBack={() => setFinding(false)}
        footer={
          <View style={styles.show}>
            {whyFind ? (
              <Text style={[textStyles.note, styles.why, { color: c.muted }]}>{whyFind}</Text>
            ) : null}
            <Button
              label={found ? `Show shops for ${found.pincode}` : 'Show shops'}
              onPress={() => found && choose(found.pincode)}
              disabled={!found}
              accessibilityHint={whyFind || undefined}
            />
          </View>
        }
      >
        <PlaceSearch selected={found} onSelect={setFound} onWholeCity={typeDigits} />
        <View style={styles.link}>
          <TextLink label="I know the six digits" onPress={() => typeDigits(null)} />
        </View>
      </Sheet>
    );
  }

  return (
    <Sheet
      isVisible
      title="Where is the site?"
      onClose={onClose}
      // Pinned, so the keyboard never covers it.
      footer={
        <Button
          label="Show shops"
          onPress={() => choose(draft)}
          disabled={!isReady}
          accessibilityHint={why || undefined}
        />
      }
    >
      <View style={styles.field}>
        <TextField
          label="Pincode"
          value={draft}
          onChangeText={(text) => setDraft(text.replace(/\D/g, ''))}
          keyboardType="number-pad"
          maxLength={6}
          placeholder="6 numbers"
          autoFocus
          returnKeyType="done"
          onSubmitEditing={() => isReady && choose(draft)}
        />
        <Text style={[textStyles.note, { color: c.muted }]}>
          {siteNote({ typed: draft, pincode, isFromAccount, city: city?.name })}
        </Text>
      </View>
      {place ? (
        <View accessible accessibilityLiveRegion="polite">
          <NoteCard icon="check" tone="good" title={placeName} message={place.state} />
        </View>
      ) : null}
      <View style={styles.link}>
        <TextLink label="Find it by area name" onPress={find} />
        {city ? (
          <TextLink label={`Skip and use ${city.pincode}`} onPress={() => choose(city.pincode)} />
        ) : null}
      </View>
      {pincode !== null && !isFromAccount ? (
        <View style={styles.clear}>
          <TextLink label="Clear pincode" onPress={() => choose(null)} />
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  field: { gap: 8 },
  show: { gap: 10 },
  why: { textAlign: 'center' },
  link: { alignItems: 'flex-start' },
  clear: { alignItems: 'center' },
});
