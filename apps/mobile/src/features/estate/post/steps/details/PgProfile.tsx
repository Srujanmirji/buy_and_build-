import { useEffect, useRef } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View, findNodeHandle } from 'react-native';
import {
  MAX_PG_ROOMS,
  MEAL_OPTIONS,
  PG_FOR_OPTIONS,
  PG_SUITABLE_OPTIONS,
  addPgRoom,
  type PgRoomDraft,
} from '@buybuild/utils/listing-form/post-property';
import { COMMON_AREA_OPTIONS, MANAGED_BY_OPTIONS, PG_SERVICE_OPTIONS, WEEKEND_MEAL_OPTIONS, livingAsks } from '@buybuild/utils/listing-form/post-living';
import { FURNISHING_OPTIONS, PARKING_OPTIONS, YES_NO, digits } from '@buybuild/utils/listing-form/post-inputs';
import { Button } from '@/features/ui/Button';
import { useColors } from '@/lib/useColors';
import { textStyles } from '@/lib/theme';
import { CheckGroup, ChoiceGroup, Field, FieldError, Space, type FieldsProps } from '../../fields';
import { addedValue, labelOf, labelsOf } from '../../rowValues';
import { MoneyRow, RowGroup, SheetRow } from '../../SheetRow';
import { PgRoomCard } from './PgRoomCard';

/** Where a screen reader goes after the rooms change: a room just added, or the list when one is removed. */
const ROOM_LIST = 'room-list';

/**
 * A PG's profile (the website's PgProfile): who it takes and its beds. Each
 * kind of room has its own rent per bed; the cheapest is what search shows.
 */
export function PgProfile({ draft, errors, update }: FieldsProps) {
  const c = useColors();
  const ask = livingAsks(draft);
  const rooms = draft.pgRooms;
  const beds = draft.pgTotalBeds && `${draft.pgTotalBeds} ${draft.pgTotalBeds === '1' ? 'bed' : 'beds'}`;
  const listHeading = useRef<Text>(null);
  const headings = useRef(new Map<string, Text>());
  const focusTarget = useRef<string | null>(null);

  // After the room is mounted (or gone), not in the handler: a new room has no heading yet there.
  useEffect(() => {
    const target = focusTarget.current;
    if (target === null) return;
    focusTarget.current = null;
    const node = target === ROOM_LIST ? listHeading.current : headings.current.get(target);
    const handle = node ? findNodeHandle(node) : null;
    if (handle !== null) AccessibilityInfo.setAccessibilityFocus(handle);
  }, [rooms.length]);

  const setRoom = (id: string, patch: Partial<PgRoomDraft>) => update({ pgRooms: rooms.map((room) => (room.id === id ? { ...room, ...patch } : room)) });
  const addRoom = () => {
    const next = addPgRoom(rooms);
    // At the cap nothing is added, so no length change would clear a target set now.
    if (next.length > rooms.length) focusTarget.current = next[next.length - 1]?.id ?? null;
    update({ pgRooms: next });
  };
  const removeRoom = (id: string) => {
    focusTarget.current = ROOM_LIST;
    update({ pgRooms: rooms.filter((room) => room.id !== id) });
  };

  return (
    <>
      <Space size={32} />
      <ChoiceGroup legend="The PG is for" options={PG_FOR_OPTIONS} value={draft.pgFor} onChange={(pgFor) => update({ pgFor })} error={errors.pgFor} />

      <Space size={44} />
      <Text ref={listHeading} style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
        Rooms and rent per bed
      </Text>
      <View style={styles.rooms}>
        {rooms.map((room, index) => (
          <PgRoomCard
            key={room.id}
            room={room}
            index={index}
            headingRef={(node) => {
              if (node) headings.current.set(room.id, node);
              else headings.current.delete(room.id);
            }}
            onChange={(patch) => setRoom(room.id, patch)}
            onRemove={() => removeRoom(room.id)}
          />
        ))}
        {rooms.length < MAX_PG_ROOMS ? (
          <Button label={rooms.length === 0 ? 'Add a kind of room' : 'Add another kind of room'} variant="secondary" onPress={addRoom} />
        ) : null}
        <FieldError message={errors.pgRooms} />
      </View>

      <Space size={48} />
      <RowGroup title="More about it">
        <SheetRow title="Name of the PG" value={draft.pgName.trim()} error={errors.pgName}>
          <Field
            label="Name of the PG"
            maxLength={120}
            placeholder="e.g. Sri Sai Ladies PG"
            value={draft.pgName}
            onChangeText={(pgName) => update({ pgName })}
            error={errors.pgName}
          />
        </SheetRow>
        <SheetRow title="Beds and who it suits" value={beds || labelsOf(PG_SUITABLE_OPTIONS, draft.pgSuitableFor)} error={errors.pgTotalBeds}>
          <Field
            label="Total beds in the PG"
            keyboardType="number-pad"
            value={draft.pgTotalBeds}
            onChangeText={(text) => update({ pgTotalBeds: digits(text, 4) })}
            error={errors.pgTotalBeds}
            isOptional
          />
          <CheckGroup
            legend="Suitable for"
            options={PG_SUITABLE_OPTIONS}
            values={draft.pgSuitableFor}
            onChange={(pgSuitableFor) => update({ pgSuitableFor })}
            hint="Leave both unticked if either is welcome."
          />
        </SheetRow>
        <SheetRow title="Meals" value={labelsOf(MEAL_OPTIONS, draft.meals)}>
          <CheckGroup
            legend="Meals provided"
            options={MEAL_OPTIONS}
            values={draft.meals}
            onChange={(meals) => update({ meals })}
            hint="Leave all unticked if food is not provided."
          />
          {ask.weekendMeals ? (
            <CheckGroup legend="Weekend meals" options={WEEKEND_MEAL_OPTIONS} values={draft.weekendMeals} onChange={(weekendMeals) => update({ weekendMeals })} />
          ) : null}
        </SheetRow>
        <MoneyRow title="Security deposit" value={draft.deposit} onChange={(deposit) => update({ deposit })} error={errors.deposit} />
        <SheetRow title="Furnishing and parking" value={labelOf(FURNISHING_OPTIONS, draft.furnishing) || labelOf(PARKING_OPTIONS, draft.parking)}>
          <ChoiceGroup legend="Furnishing" options={FURNISHING_OPTIONS} value={draft.furnishing} onChange={(furnishing) => update({ furnishing })} isOptional />
          <ChoiceGroup legend="Parking" options={PARKING_OPTIONS} value={draft.parking} onChange={(parking) => update({ parking })} isOptional />
        </SheetRow>
        <SheetRow title="Shared spaces and services" value={addedValue(draft, ['commonAreas', 'pgServices'])}>
          <CheckGroup legend="Common areas" options={COMMON_AREA_OPTIONS} values={draft.commonAreas} onChange={(commonAreas) => update({ commonAreas })} />
          <CheckGroup legend="Services" options={PG_SERVICE_OPTIONS} values={draft.pgServices} onChange={(pgServices) => update({ pgServices })} />
        </SheetRow>
        <SheetRow title="Who runs it" value={labelOf(MANAGED_BY_OPTIONS, draft.pgManagedBy) || addedValue(draft, ['isManagerOnSite'])}>
          <ChoiceGroup legend="The PG is run by" options={MANAGED_BY_OPTIONS} value={draft.pgManagedBy} onChange={(pgManagedBy) => update({ pgManagedBy })} isOptional />
          <ChoiceGroup
            legend="Manager lives on site"
            options={YES_NO}
            value={draft.isManagerOnSite}
            onChange={(isManagerOnSite) => update({ isManagerOnSite })}
            isOptional
          />
        </SheetRow>
      </RowGroup>
    </>
  );
}

const styles = StyleSheet.create({
  rooms: { gap: 32, marginTop: 14 },
});
