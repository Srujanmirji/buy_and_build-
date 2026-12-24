import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocation } from '@/features/location/locationStore';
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

  const choose = (next: string | null) => {
    setPincode(next);
    onChosen();
  };

  return (
    <Sheet
      isVisible
      title="Your pincode"
      onClose={onClose}
      footer={<Button label="Show sellers" onPress={() => choose(draft)} disabled={!isReady} />}
    >
      <Text style={[textStyles.body, { color: c.inkSoft }]}>
        {isFromAccount
          ? 'From your account. Change it here for a site somewhere else.'
          : 'Enter your site’s pincode to see the sellers who serve it.'}
      </Text>
      <NumberField
        label="Pincode"
        kind="code"
        value={draft}
        onChangeText={setDraft}
        maxLength={6}
        returnKeyType="done"
        onSubmitEditing={() => isReady && choose(draft)}
      />
      {pincode !== null && !isFromAccount ? (
        <View style={styles.clear}>
          <TextLink label="Clear pincode" onPress={() => choose(null)} />
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({ clear: { alignItems: 'flex-start' } });
