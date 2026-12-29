import { useState } from 'react';
import { Text } from 'react-native';
import { useLocation } from '@/features/location/locationStore';
import { Button } from '@/features/ui/Button';
import { NumberField } from '@/features/ui/NumberField';
import { Sheet } from '@/features/ui/Sheet';
import { TextLink } from '@/features/ui/TextLink';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { areaNote, pincodeWhy } from './providerSearch';
import type { DirectoryArea } from './useDirectoryArea';

interface AreaSheetProps {
  isVisible: boolean;
  onClose: () => void;
  area: DirectoryArea;
}

/** Where to look for a business: a pincode's district, or everywhere. Opens from the place at the top of Services. */
export function AreaSheet(props: AreaSheetProps) {
  return (
    <Sheet isVisible={props.isVisible} title="Choose your area" onClose={props.onClose}>
      {/* Starts again when the pincode changes elsewhere, so the box never shows an old one. */}
      <AreaForm key={props.area.pincode ?? ''} {...props} />
    </Sheet>
  );
}

function AreaForm({ onClose, area }: AreaSheetProps) {
  const c = useColors();
  const { setPincode } = useLocation();
  const [draft, setDraft] = useState(area.pincode ?? '');
  const why = pincodeWhy(draft);
  const isReady = why === '';

  const show = () => {
    if (!isReady) return;
    setPincode(draft);
    area.setAll(false);
    onClose();
  };
  const showAll = () => {
    area.setAll(true);
    onClose();
  };

  return (
    <>
      <NumberField label="Your pincode" kind="code" isSpaced value={draft} onChangeText={setDraft} maxLength={6} onSubmitEditing={show} />
      <Text style={[textStyles.body, { color: c.ink }]}>
        {areaNote({ pincode: area.pincode, isAll: area.isAll, district: area.district, hasFailed: area.hasFailed, isListed: area.isReady })}
      </Text>
      {why ? <Text style={[textStyles.note, { color: c.muted }]}>{why}</Text> : null}
      <Button
        label="Show businesses near me"
        onPress={show}
        disabled={!isReady}
        accessibilityHint={why || undefined}
      />
      {area.canRetry && !area.isAll ? (
        <Button label="Look up my pincode again" variant="secondary" onPress={() => void area.retry()} />
      ) : null}
      {area.pincode !== null && area.district !== null && !area.isAll ? (
        <Button label="Show all areas" variant="secondary" onPress={showAll} />
      ) : null}
      {area.pincode !== null ? (
        <TextLink
          label="Clear my pincode"
          onPress={() => {
            setPincode(null);
            onClose();
          }}
        />
      ) : null}
    </>
  );
}
