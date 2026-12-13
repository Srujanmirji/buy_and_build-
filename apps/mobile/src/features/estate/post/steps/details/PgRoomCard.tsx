import { StyleSheet, Text, View } from 'react-native';
import { formatPropertyPrice, parseRupeesToPaise } from '@buybuild/utils/formatters';
import { SHARING_OPTIONS, type PgRoomDraft } from '@buybuild/utils/listing-form/post-property';
import { ROOM_FACILITY_OPTIONS, roomBedsProblem } from '@buybuild/utils/listing-form/post-living';
import { digits, moneyText } from '@buybuild/utils/listing-form/post-inputs';
import { Button } from '@/features/ui/Button';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
import { CheckBox, CheckGroup, ChoiceGroup, Field, fieldStyles } from '../../fields';

interface PgRoomCardProps {
  room: PgRoomDraft;
  index: number;
  /** The "Room N" heading, so the PG profile can move a screen reader to a room just added. */
  headingRef: (node: Text | null) => void;
  onChange: (patch: Partial<PgRoomDraft>) => void;
  onRemove: () => void;
}

/**
 * One kind of room in a PG (the website's PgRoomCard): its sharing, rent per
 * bed, beds and what is in it. Every control says its room, as several rooms
 * read alike to a screen reader.
 */
export function PgRoomCard({ room, index, headingRef, onChange, onRemove }: PgRoomCardProps) {
  const c = useColors();
  const name = `Room ${index + 1}`;
  const rent = parseRupeesToPaise(room.rent);

  return (
    <View style={[styles.card, { borderColor: c.border }]}>
      <Text ref={headingRef} style={[textStyles.headline, { color: c.ink }]} accessibilityRole="header">
        {name}
      </Text>
      <ChoiceGroup legend={`Sharing in room ${index + 1}`} options={SHARING_OPTIONS} value={room.sharing} onChange={(sharing) => onChange({ sharing })} />
      <Field
        label="Rent per bed, a month"
        accessibilityLabel={`${name}: rent per bed, a month`}
        prefix="₹"
        keyboardType="decimal-pad"
        value={room.rent}
        onChangeText={(text) => onChange({ rent: moneyText(text) })}
        hint={rent === null ? undefined : `${formatPropertyPrice(rent)} a bed`}
      />
      <View style={fieldStyles.row}>
        <View style={fieldStyles.half}>
          <Field
            label="Beds in all"
            accessibilityLabel={`${name}: beds in all (optional)`}
            keyboardType="number-pad"
            value={room.totalBeds}
            onChangeText={(text) => onChange({ totalBeds: digits(text, 3) })}
            error={roomBedsProblem(room)}
            isOptional
          />
        </View>
        <View style={fieldStyles.half}>
          <Field
            label="Beds free"
            accessibilityLabel={`${name}: beds free (optional)`}
            keyboardType="number-pad"
            value={room.beds}
            onChangeText={(text) => onChange({ beds: digits(text, 3) })}
            isOptional
          />
        </View>
      </View>
      <CheckBox
        label="Attached bathroom"
        accessibilityLabel={`${name}: attached bathroom`}
        checked={room.hasAttachedBath}
        onChange={(hasAttachedBath) => onChange({ hasAttachedBath })}
      />
      <CheckBox label="AC" accessibilityLabel={`${name}: AC`} checked={room.hasAc} onChange={(hasAc) => onChange({ hasAc })} />
      <CheckGroup legend={`In room ${index + 1}`} options={ROOM_FACILITY_OPTIONS} values={room.facilities} onChange={(facilities) => onChange({ facilities })} />
      <Button label={`${name}: remove`} variant="destructive" onPress={onRemove} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 16, padding: 14, borderWidth: 1, borderRadius: radius.control, borderCurve: 'continuous' },
});
