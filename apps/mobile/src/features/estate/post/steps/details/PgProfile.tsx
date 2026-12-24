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
import { FURNISHING_OPTIONS, PARKING_OPTIONS, YES_NO, digits } from '@buybuild/utils/listing-form/post-inputs';
import { Button } from '@/features/ui/Button';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { useColors } from '@/lib/useColors';
import { textStyles } from '@/lib/theme';
import { CheckGroup, ChoiceGroup, Field, FieldError, type FieldsProps } from '../../fields';
import { Block, SubLegend } from '../../parts';
import { labelOf, labelsOf } from '../../rowValues';
import { MoneyRow, RowGroup, SheetRow } from '../../SheetRow';
import { OutlinedCard } from './OutlinedCard';
import { PgRoomCard } from './PgRoomCard';
import { openedRooms } from './summaries';

/** Where a screen reader goes after the rooms change: a room just added, or the list when one is removed. */
const ROOM_LIST = 'room-list';

export const PG_LIFT = 64;

/**
 * A PG's profile (PostPg, the website's PgProfile): who it takes and its beds.
 * Each kind of room has its own rent per bed; the cheapest is what search
 * shows. The first room starts open; one tapped, added or in trouble opens
 * too, and none closes by itself.
 */
export function PgProfile({ draft, errors, update }: FieldsProps) {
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

  return (
    <>
      <OverlapCard lift={PG_LIFT}>
        <View style={styles.who}>
          <ChoiceGroup
            legend="The PG is for"
            isSubLegend
            isSegmented
            options={PG_FOR_OPTIONS}
            value={draft.pgFor}
            onChange={(pgFor) => update({ pgFor })}
            error={errors.pgFor}
          />
          <Field
            label="Name of the PG"
            maxLength={120}
            placeholder="e.g. Sri Sai Ladies PG"
            value={draft.pgName}
            onChangeText={(pgName) => update({ pgName })}
            error={errors.pgName}
            isOptional
          />
        </View>
      </OverlapCard>

      <View style={styles.sections}>
        <View style={styles.rooms}>
          <View style={styles.roomsHead}>
            <Text ref={listHeading} style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
              Rooms and rent per bed
            </Text>
            <Text style={[textStyles.bodySmall, { color: c.muted }]}>Search shows the rent of your cheapest bed.</Text>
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
          {rooms.length < MAX_PG_ROOMS ? (
            <Button label={rooms.length === 0 ? 'Add a kind of room' : 'Add another kind of room'} variant="secondary" icon="plus" onPress={addRoom} />
          ) : null}
          <FieldError message={errors.pgRooms} />
        </View>

        <Block title="Meals provided" isOptional>
          <OutlinedCard>
            <CheckGroup
              legend="Meals provided"
              isLegendHidden
              options={MEAL_OPTIONS}
              values={draft.meals}
              onChange={(meals) => update({ meals })}
              hint="Leave all unticked if food is not provided."
            />
            {ask.weekendMeals ? (
              <View style={styles.weekend}>
                <SubLegend>Weekend meals</SubLegend>
                <CheckGroup
                  legend="Weekend meals"
                  isLegendHidden
                  options={WEEKEND_MEAL_OPTIONS}
                  values={draft.weekendMeals}
                  onChange={(weekendMeals) => update({ weekendMeals })}
                />
              </View>
            ) : null}
          </OutlinedCard>
        </Block>

        <CheckGroup
          legend="Suitable for"
          options={PG_SUITABLE_OPTIONS}
          values={draft.pgSuitableFor}
          onChange={(pgSuitableFor) => update({ pgSuitableFor })}
          hint="Leave both unticked if either is welcome."
        />
        <ChoiceGroup legend="Furnishing" isSegmented options={FURNISHING_OPTIONS} value={draft.furnishing} onChange={(furnishing) => update({ furnishing })} isOptional />

        <RowGroup title="More about the PG">
          <SheetRow title="Total beds in the PG" value={draft.pgTotalBeds} error={errors.pgTotalBeds}>
            <Field
              label="Total beds in the PG"
              keyboardType="number-pad"
              value={draft.pgTotalBeds}
              onChangeText={(text) => update({ pgTotalBeds: digits(text, 4) })}
              error={errors.pgTotalBeds}
              isOptional
            />
          </SheetRow>
          <MoneyRow title="Security deposit" value={draft.deposit} onChange={(deposit) => update({ deposit })} error={errors.deposit} />
          <SheetRow title="Parking" value={labelOf(PARKING_OPTIONS, draft.parking)}>
            <ChoiceGroup legend="Parking" options={PARKING_OPTIONS} value={draft.parking} onChange={(parking) => update({ parking })} isOptional />
          </SheetRow>
          <SheetRow title="Common areas" value={labelsOf(COMMON_AREA_OPTIONS, draft.commonAreas)}>
            <CheckGroup legend="Common areas" options={COMMON_AREA_OPTIONS} values={draft.commonAreas} onChange={(commonAreas) => update({ commonAreas })} />
          </SheetRow>
          <SheetRow title="Services" value={labelsOf(PG_SERVICE_OPTIONS, draft.pgServices)}>
            <CheckGroup legend="Services" options={PG_SERVICE_OPTIONS} values={draft.pgServices} onChange={(pgServices) => update({ pgServices })} />
          </SheetRow>
          <SheetRow title="The PG is run by" value={labelOf(MANAGED_BY_OPTIONS, draft.pgManagedBy)}>
            <ChoiceGroup legend="The PG is run by" options={MANAGED_BY_OPTIONS} value={draft.pgManagedBy} onChange={(pgManagedBy) => update({ pgManagedBy })} isOptional />
          </SheetRow>
          <SheetRow title="Manager lives on site" value={labelOf(YES_NO, draft.isManagerOnSite)}>
            <ChoiceGroup
              legend="Manager lives on site"
              options={YES_NO}
              value={draft.isManagerOnSite}
              onChange={(isManagerOnSite) => update({ isManagerOnSite })}
              isOptional
            />
          </SheetRow>
        </RowGroup>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  who: { gap: 18 },
  sections: { marginTop: 32, gap: 28 },
  rooms: { gap: 12 },
  roomsHead: { gap: 6 },
  weekend: { gap: 10 },
});
