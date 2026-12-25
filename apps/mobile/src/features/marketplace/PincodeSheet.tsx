import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocation } from '@/features/location/locationStore';
import { PlaceSearch } from '@/features/location/PlaceSearch';
import type { PlaceRow } from '@/features/location/places';
import { Button } from '@/features/ui/Button';
import { NumberField } from '@/features/ui/NumberField';
import { Sheet } from '@/features/ui/Sheet';
import { TextLink } from '@/features/ui/TextLink';
import { textStyles } from '@/lib/theme';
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

function PincodeForm({ onClose, onChosen }: { onClose: () => void; onChosen: () => void }) {
  const c = useColors();
  const { pincode, isFromAccount, setPincode } = useLocation();
  const [draft, setDraft] = useState(pincode ?? '');
  const isReady = /^[1-9][0-9]{5}$/.test(draft);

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
    return (
      <Sheet
        isVisible
        title="Find your pincode"
        onClose={onClose}
        onBack={() => setFinding(false)}
        footer={
          <Button
            label={found ? `Show sellers for ${found.pincode}` : 'Show sellers'}
            onPress={() => found && choose(found.pincode)}
            disabled={!found}
          />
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
      title="Set your pincode"
      onClose={onClose}
      // Pinned, so the keyboard never covers it.
      footer={<Button label="Show" onPress={() => choose(draft)} disabled={!isReady} />}
    >
      <View style={styles.field}>
        <NumberField
          label="Your pincode"
          kind="code"
          isSpaced
          value={draft}
          onChangeText={setDraft}
          maxLength={6}
          placeholder="580020"
          autoFocus
          returnKeyType="done"
          onSubmitEditing={() => isReady && choose(draft)}
        />
        <Text style={[textStyles.note, { color: c.muted }]}>
          {city
            ? `${city.name} has many pincodes. Type yours.`
            : isFromAccount
            ? 'From your account. Change it here for a site somewhere else.'
            : 'Enter your site’s pincode to see the sellers who serve it.'}
        </Text>
      </View>
      <View style={styles.link}>
        <TextLink label="Find it by area name" onPress={find} />
        {city ? <TextLink label={`Skip and use ${city.pincode}`} onPress={() => choose(city.pincode)} /> : null}
      </View>
      {pincode !== null && !isFromAccount ? (
        <View style={styles.link}>
          <TextLink label="Clear pincode" onPress={() => choose(null)} />
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  field: { gap: 8 },
  link: { alignItems: 'flex-start' },
});
