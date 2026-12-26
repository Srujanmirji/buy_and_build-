import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatPropertyPrice, parseRupeesToPaise } from '@buybuild/utils/formatters';
import { digits } from '@buybuild/utils/listing-form/post-inputs';
import { ROOM_FACILITY_OPTIONS, roomBedsProblem } from '@buybuild/utils/listing-form/post-living';
import { SHARING_OPTIONS, type PgRoomDraft } from '@buybuild/utils/listing-form/post-property';
import { Chip } from '@/features/ui/Chip';
import { Icon } from '@/features/ui/Icon';
import { TextLink } from '@/features/ui/TextLink';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { Field, FieldError, MoneyField, fieldStyles } from '../../fields';
import { Block, SubLegend } from '../../parts';
import { named } from '../../rowValues';
import { roomLine } from './summaries';

const SHARING = named(SHARING_OPTIONS, { '1': 'Single', '2': 'Twin', '3': 'Triple', '4': '4 or more' });
const FACILITIES = named(ROOM_FACILITY_OPTIONS, { attached_balcony: 'Balcony' });

interface PgRoomCardProps {
  room: PgRoomDraft;
  index: number;
  isOpen: boolean;
  onOpen: () => void;
  /** The "Room N" heading, so the PG profile can move a screen reader to a room just added. */
  headingRef: (node: Text | null) => void;
  onChange: (patch: Partial<PgRoomDraft>) => void;
  onRemove: () => void;
}

/**
 * One kind of room in a PG (the website's PgRoomCard): its sharing, rent per
 * bed, beds and what is in it. Closed it is one line. Every control says its
 * room, as several rooms read alike to a screen reader.
 */
export function PgRoomCard({ room, index, isOpen, onOpen, headingRef, onChange, onRemove }: PgRoomCardProps) {
  const c = useColors();
  const name = `Room type ${index + 1}`;
  const rent = parseRupeesToPaise(room.rent);
  const price = rent === null ? '' : formatPropertyPrice(rent);

  if (!isOpen) {
    const line = roomLine(room);
    return (
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={[name, line, price && `${price} a bed`].filter(Boolean).join(', ')}
        accessibilityState={{ expanded: false }}
        style={({ pressed }) => [styles.closed, { backgroundColor: pressed ? c.raised : c.page }]}
      >
        <View style={styles.words}>
          <Text style={[textStyles.rowTitle, { color: c.ink }]}>{name}</Text>
          {line ? <Text style={[textStyles.bodySmall, { color: c.muted }]}>{line}</Text> : null}
        </View>
        {price ? (
          <View style={styles.price}>
            <Text style={[textStyles.price, { color: c.ink }]}>{price}</Text>
            <Text style={[textStyles.note, { color: c.muted }]}>a bed</Text>
          </View>
        ) : null}
        <Icon name="chevronDown" size={24} color={c.ink} />
      </Pressable>
    );
  }

  const chips = [
    { label: 'Own bathroom', isOn: room.hasAttachedBath, toggle: () => onChange({ hasAttachedBath: !room.hasAttachedBath }) },
    { label: 'AC', isOn: room.hasAc, toggle: () => onChange({ hasAc: !room.hasAc }) },
    ...FACILITIES.map(({ value, label }) => {
      const isOn = room.facilities.includes(value);
      const toggle = () =>
        onChange({ facilities: ROOM_FACILITY_OPTIONS.map((each) => each.value).filter((each) => (each === value ? !isOn : room.facilities.includes(each))) });
      return { label, isOn, toggle };
    }),
  ];
  const bedsProblem = roomBedsProblem(room);

  const beds = (label: string, key: 'totalBeds' | 'beds') => (
    <View style={fieldStyles.half}>
      <Field label={label} accessibilityLabel={`${name}: ${label}`} keyboardType="number-pad" value={room[key]} onChangeText={(text) => onChange({ [key]: digits(text, 3) })} />
    </View>
  );

  return (
    <Block>
      <View style={styles.head}>
        <Text ref={headingRef} style={[textStyles.heading, styles.words, { color: c.ink }]} accessibilityRole="header">
          {name}
        </Text>
        <TextLink label="Remove" accessibilityLabel={`Remove ${name.toLowerCase()}`} onPress={onRemove} />
      </View>
      <View style={styles.part}>
        <SubLegend>Sharing</SubLegend>
        <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={`Sharing in ${name.toLowerCase()}`}>
          {SHARING.map((option) => (
            <Chip
              key={option.value}
              role="radio"
              label={option.label}
              accessibilityLabel={`${name}: ${option.label}`}
              isSelected={room.sharing === option.value}
              onPress={() => onChange({ sharing: option.value })}
            />
          ))}
        </View>
      </View>
      <MoneyField label="Rent for one bed, a month" accessibilityLabel={`${name}: rent for one bed, a month, in rupees`} value={room.rent} onChangeText={(text) => onChange({ rent: text })} />
      <View>
        <View style={fieldStyles.row}>
          {beds('Beds of this kind', 'totalBeds')}
          {beds('Beds free now', 'beds')}
        </View>
        <FieldError message={bedsProblem} />
      </View>
      <View style={styles.part}>
        <SubLegend>What the room has</SubLegend>
        <View style={styles.chips}>
          {chips.map((chip) => (
            <Chip key={chip.label} role="checkbox" label={chip.label} accessibilityLabel={`${name}: ${chip.label}`} isSelected={chip.isOn} onPress={chip.toggle} />
          ))}
        </View>
      </View>
    </Block>
  );
}

const styles = StyleSheet.create({
  closed: { minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  words: { flex: 1 },
  price: { alignItems: 'flex-end' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: -8, marginBottom: -12 },
  part: { gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
