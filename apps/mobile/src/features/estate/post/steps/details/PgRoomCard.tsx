import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatPropertyPrice, parseRupeesToPaise } from '@buybuild/utils/formatters';
import { digits, moneyText } from '@buybuild/utils/listing-form/post-inputs';
import { ROOM_FACILITY_OPTIONS, roomBedsProblem } from '@buybuild/utils/listing-form/post-living';
import { SHARING_OPTIONS, type PgRoomDraft } from '@buybuild/utils/listing-form/post-property';
import { Chip } from '@/features/ui/Chip';
import { Icon } from '@/features/ui/Icon';
import { NumberField } from '@/features/ui/NumberField';
import { minTouch, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { FieldError, Note } from '../../fields';
import { SubLegend } from '../../parts';
import { plainNumber } from '../../rowValues';
import { CountTile, TileRow } from './CountTile';
import { OutlinedCard } from './OutlinedCard';
import { roomLine } from './summaries';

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
  const name = `Room ${index + 1}`;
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
        style={({ pressed }) => [styles.closed, { borderColor: c.line, backgroundColor: pressed ? c.raised : c.page }]}
      >
        <View style={styles.words}>
          <Text style={[textStyles.heading, { color: c.ink }]}>{name}</Text>
          {line ? <Text style={[textStyles.bodySmall, { color: c.muted }]}>{line}</Text> : null}
        </View>
        {price ? (
          <View style={styles.price}>
            <Text style={[textStyles.titleSmall, { color: c.ink }]}>{price}</Text>
            <Text style={[textStyles.note, { color: c.muted }]}>a bed</Text>
          </View>
        ) : null}
        <Icon name="chevronDown" size={24} color={c.ink} />
      </Pressable>
    );
  }

  const chips = [
    { label: 'Attached bathroom', isOn: room.hasAttachedBath, toggle: () => onChange({ hasAttachedBath: !room.hasAttachedBath }) },
    { label: 'AC', isOn: room.hasAc, toggle: () => onChange({ hasAc: !room.hasAc }) },
    ...ROOM_FACILITY_OPTIONS.map(({ value, label }) => {
      const isOn = room.facilities.includes(value);
      const toggle = () =>
        onChange({ facilities: ROOM_FACILITY_OPTIONS.map((each) => each.value).filter((each) => (each === value ? !isOn : room.facilities.includes(each))) });
      return { label, isOn, toggle };
    }),
  ];
  const bedsProblem = roomBedsProblem(room);

  return (
    <OutlinedCard>
      <View style={styles.head}>
        <Text ref={headingRef} style={[textStyles.heading, styles.words, { color: c.ink }]} accessibilityRole="header">
          {name}
        </Text>
        <Pressable
          onPress={onRemove}
          accessibilityRole="button"
          accessibilityLabel={`Remove ${name.toLowerCase()}`}
          style={({ pressed }) => [styles.remove, pressed && styles.pressed]}
        >
          <Text style={[textStyles.labelSmall, styles.underline, { color: c.danger }]}>Remove</Text>
        </Pressable>
      </View>
      <View style={styles.part}>
        <SubLegend>Sharing</SubLegend>
        <View style={styles.sharing} accessibilityRole="radiogroup" accessibilityLabel={`Sharing in ${name.toLowerCase()}`}>
          {SHARING_OPTIONS.map((option) => {
            const isOn = room.sharing === option.value;
            return (
              <Pressable
                key={option.value}
                onPress={() => onChange({ sharing: option.value })}
                accessibilityRole="radio"
                accessibilityLabel={`${name}: ${option.label}`}
                accessibilityState={{ selected: isOn, checked: isOn }}
                style={[styles.choice, { backgroundColor: isOn ? c.ink : c.page, borderColor: isOn ? c.ink : c.controlLine }]}
              >
                <Text style={[textStyles.labelSmall, styles.centre, { color: isOn ? c.onInk : c.ink }]}>{option.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      <View style={styles.part}>
        <NumberField
          label="Rent per bed, a month"
          accessibilityLabel={`${name}: rent per bed, a month`}
          kind="money"
          value={plainNumber(room.rent)}
          onChangeText={(text) => onChange({ rent: moneyText(text) })}
          hasDecimals
        />
        {price ? <Note>{`${price} a bed`}</Note> : null}
      </View>
      <View style={styles.part}>
        <TileRow>
          <CountTile isTyped label="Beds in all" spokenLabel={`${name}: beds in all`} value={room.totalBeds} onChange={(totalBeds) => onChange({ totalBeds: digits(totalBeds, 3) })} max={999} />
          <CountTile isTyped label="Beds free" spokenLabel={`${name}: beds free`} value={room.beds} onChange={(beds) => onChange({ beds: digits(beds, 3) })} max={999} />
        </TileRow>
        <FieldError message={bedsProblem} />
      </View>
      <View style={styles.part}>
        <SubLegend>In this room</SubLegend>
        <View style={styles.chips}>
          {chips.map((chip) => (
            <Chip key={chip.label} role="checkbox" label={chip.label} accessibilityLabel={`${name}: ${chip.label}`} isSelected={chip.isOn} onPress={chip.toggle} />
          ))}
        </View>
      </View>
    </OutlinedCard>
  );
}

const styles = StyleSheet.create({
  closed: { minHeight: 84, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 16, borderWidth: 1, borderRadius: radius.card, borderCurve: 'continuous' },
  words: { flex: 1 },
  price: { alignItems: 'flex-end' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: -8, marginBottom: -8 },
  remove: { minWidth: minTouch, minHeight: minTouch, alignItems: 'center', justifyContent: 'center' },
  underline: { textDecorationLine: 'underline' },
  part: { gap: 10 },
  sharing: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: {
    flexGrow: 1,
    flexBasis: '40%',
    minHeight: minTouch,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  centre: { textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pressed: { opacity: 0.75 },
});
