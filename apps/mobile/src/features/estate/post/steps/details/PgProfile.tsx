import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View, findNodeHandle } from 'react-native';
import {
  MAX_PG_ROOMS,
  MEAL_OPTIONS,
  PG_FOR_OPTIONS,
  PG_SUITABLE_OPTIONS,
  addPgRoom,
  type PgRoomDraft,
} from '@buybuild/utils/listing-form/post-property';
import {
  COMMON_AREA_OPTIONS,
  MANAGED_BY_OPTIONS,
  PG_SERVICE_OPTIONS,
  WEEKEND_MEAL_OPTIONS,
  livingAsks,
} from '@buybuild/utils/listing-form/post-living';
import { PARKING_OPTIONS, digits } from '@buybuild/utils/listing-form/post-inputs';
import { Button } from '@/features/ui/Button';
import { useColors } from '@/lib/useColors';
import { textStyles } from '@/lib/theme';
import { CheckGroup, ChoiceGroup, Field, FieldError, MoneyField, Note, YesToggle, type FieldsProps } from '../../fields';
import { Block } from '../../parts';
import { named } from '../../rowValues';
import { Furnishing } from './FurnishingField';
import { PgRoomCard } from './PgRoomCard';
import { bedsLine, openedRooms } from './summaries';

/** Where a screen reader goes after the rooms change: a room just added, or the list when one is removed. */
const ROOM_LIST = 'room-list';

const MANAGERS = named(MANAGED_BY_OPTIONS, { professional: 'A company' });

/**
 * A PG's profile (PostPg, the website's PgProfile): who it takes and its beds.
 * Each kind of room has its own rent per bed; the cheapest is what search
 * shows. The first room starts open; one tapped, added or in trouble opens
 * too, and none closes by itself.
 */
export function PgProfile(fields: FieldsProps) {
  const { draft, errors, update } = fields;
  const c = useColors();
  const ask = livingAsks(draft);
  const rooms = draft.pgRooms;
  const [openIds, setOpenIds] = useState<ReadonlySet<string>>(() => new Set(rooms.slice(0, 1).map((room) => room.id)));
  const opened = openedRooms(openIds, rooms, Boolean(errors.pgRooms));
  if (opened !== openIds) setOpenIds(opened);
  const listHeading = useRef<Text>(null);
  const headings = useRef(new Map<string, Text>());
  const focusTarget = useRef<string | null>(null);

  // After the room is mounted (or gone), not in the handler: a new room has no heading yet there.
  useEffect(() => {
    const target = focusTarget.current;
    if (target === null) return;
    const node = target === ROOM_LIST ? listHeading.current : headings.current.get(target);
    const handle = node ? findNodeHandle(node) : null;
    if (handle === null) return;
    focusTarget.current = null;
    AccessibilityInfo.setAccessibilityFocus(handle);
  }, [rooms.length, openIds]);

  const setRoom = (id: string, patch: Partial<PgRoomDraft>) => update({ pgRooms: rooms.map((room) => (room.id === id ? { ...room, ...patch } : room)) });
  const openRoom = (id: string) => {
    focusTarget.current = id;
    setOpenIds((ids) => new Set([...ids, id]));
  };
  const addRoom = () => {
    const next = addPgRoom(rooms);
    // At the cap nothing is added, so no length change would clear a target set now.
    if (next.length > rooms.length) {
      const added = next[next.length - 1];
      if (added) openRoom(added.id);
    }
    update({ pgRooms: next });
  };
  const removeRoom = (id: string) => {
    focusTarget.current = ROOM_LIST;
    setOpenIds((ids) => new Set([...ids].filter((each) => each !== id)));
    update({ pgRooms: rooms.filter((room) => room.id !== id) });
  };

  const beds = bedsLine(rooms);
  return (
    <>
      <Block>
        <Field
          label="Name of the PG"
          maxLength={120}
          placeholder="e.g. Sri Sai Ladies PG"
          value={draft.pgName}
          onChangeText={(pgName) => update({ pgName })}
          error={errors.pgName}
          isOptional
        />
        <ChoiceGroup legend="Who is it for?" isSegmented options={PG_FOR_OPTIONS} value={draft.pgFor} onChange={(pgFor) => update({ pgFor })} error={errors.pgFor} />
        <CheckGroup
          legend="Good for"
          options={PG_SUITABLE_OPTIONS}
          values={draft.pgSuitableFor}
          onChange={(pgSuitableFor) => update({ pgSuitableFor })}
          hint="Leave both unticked if either is welcome."
        />
      </Block>

      <View style={styles.roomsHead}>
        <Text ref={listHeading} style={[textStyles.titleSmall, { color: c.ink }]} accessibilityRole="header">
          Rooms
        </Text>
        {beds ? <Text style={[textStyles.bodySmall, { color: c.muted }]}>{beds}</Text> : null}
      </View>
      {rooms.map((room, index) => (
        <PgRoomCard
          key={room.id}
          room={room}
          index={index}
          isOpen={opened.has(room.id)}
          onOpen={() => openRoom(room.id)}
          headingRef={(node) => {
            if (node) headings.current.set(room.id, node);
            else headings.current.delete(room.id);
          }}
          onChange={(patch) => setRoom(room.id, patch)}
          onRemove={() => removeRoom(room.id)}
        />
      ))}
      {rooms.length < MAX_PG_ROOMS ? <Button label="Add room type" variant="secondary" onPress={addRoom} /> : null}
      <FieldError message={errors.pgRooms} />
      <Text style={[textStyles.caption, styles.centre, { color: c.muted }]}>
        You can add up to {MAX_PG_ROOMS} kinds of rooms. Search shows the rent of your cheapest bed.
      </Text>

      <Block title="Meals">
        <CheckGroup
          legend={ask.weekendMeals ? 'Monday to Friday' : 'Meals you serve'}
          options={MEAL_OPTIONS}
          values={draft.meals}
          onChange={(meals) => update({ meals })}
        />
        {ask.weekendMeals ? (
          <CheckGroup legend="Saturday and Sunday" options={WEEKEND_MEAL_OPTIONS} values={draft.weekendMeals} onChange={(weekendMeals) => update({ weekendMeals })} />
        ) : null}
        <Note>Leave all empty if you do not serve food.</Note>
      </Block>

      <Block title="Money and comfort">
        <MoneyField label="Deposit" value={draft.deposit} onChangeText={(deposit) => update({ deposit })} error={errors.deposit} hint="Given back when they leave" />
        <Furnishing {...fields} />
        <ChoiceGroup legend="Parking" options={PARKING_OPTIONS} value={draft.parking} onChange={(parking) => update({ parking })} />
        <Field
          label="Beds in the whole PG"
          keyboardType="number-pad"
          value={draft.pgTotalBeds}
          onChangeText={(text) => update({ pgTotalBeds: digits(text, 4) })}
          error={errors.pgTotalBeds}
        />
      </Block>

      <Block title="Shared space and help" isOptional>
        <CheckGroup legend="Shared areas" options={COMMON_AREA_OPTIONS} values={draft.commonAreas} onChange={(commonAreas) => update({ commonAreas })} />
        <CheckGroup legend="Services" options={PG_SERVICE_OPTIONS} values={draft.pgServices} onChange={(pgServices) => update({ pgServices })} />
        <ChoiceGroup legend="Who runs it?" options={MANAGERS} value={draft.pgManagedBy} onChange={(pgManagedBy) => update({ pgManagedBy })} />
        <YesToggle label="Manager lives here" value={draft.isManagerOnSite} onChange={(isManagerOnSite) => update({ isManagerOnSite })} />
      </Block>
    </>
  );
}

const styles = StyleSheet.create({
  roomsHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 12, marginTop: 8 },
  centre: { textAlign: 'center' },
});
