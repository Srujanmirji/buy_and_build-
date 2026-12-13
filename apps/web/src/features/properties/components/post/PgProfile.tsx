import {
  MAX_PG_ROOMS,
  MEAL_OPTIONS,
  PG_FOR_OPTIONS,
  PG_SUITABLE_OPTIONS,
  newPgRoom,
  type PgRoomDraft,
} from '@buybuild/utils/listing-form/post-property';
import {
  COMMON_AREA_OPTIONS,
  MANAGED_BY_OPTIONS,
  PG_SERVICE_OPTIONS,
  WEEKEND_MEAL_OPTIONS,
  livingAsks,
} from '@buybuild/utils/listing-form/post-living';
import type { StepProps } from './BasicsStep';
import { CheckGroup, ChoiceGroup, TextField } from './PostFields';
import { PgRoomCard } from './PgRoomCard';
import { FURNISHING_OPTIONS, PARKING_OPTIONS, YES_NO, digits, moneyText } from './post-inputs';

/**
 * A PG's profile: who it takes and its beds. Each kind of room has its own
 * rent per bed, so "single with bath" and "twin" can be priced apart; the
 * cheapest is what search shows.
 */
export function PgProfile({ draft, errors, update }: StepProps) {
  const ask = livingAsks(draft);
  const rooms = draft.pgRooms.length ? draft.pgRooms : [];
  const setRoom = (id: string, patch: Partial<PgRoomDraft>) =>
    update({ pgRooms: rooms.map((room) => (room.id === id ? { ...room, ...patch } : room)) });

  return (
    <>
      <TextField
        id="post-pg-name"
        label="Name of the PG"
        maxLength={120}
        placeholder="e.g. Sri Sai Ladies PG"
        value={draft.pgName}
        onChange={(pgName) => update({ pgName })}
        optional
      />

      <ChoiceGroup
        name="pgFor"
        legend="The PG is for"
        options={PG_FOR_OPTIONS}
        value={draft.pgFor}
        onChange={(pgFor) => update({ pgFor })}
        error={errors.pgFor}
      />

      <CheckGroup
        name="pgSuitableFor"
        legend="Suitable for"
        options={PG_SUITABLE_OPTIONS}
        values={draft.pgSuitableFor}
        onChange={(pgSuitableFor) => update({ pgSuitableFor })}
        hint="Leave both unticked if either is welcome."
      />

      <TextField
        id="post-pg-total-beds"
        label="Total beds in the PG"
        inputMode="numeric"
        value={draft.pgTotalBeds}
        onChange={(text) => update({ pgTotalBeds: digits(text, 4) })}
        error={errors.pgTotalBeds}
        optional
      />

      <fieldset
        className="property-post-rooms"
        aria-describedby={errors.pgRooms ? 'post-pg-rooms-error' : undefined}
      >
        <legend>Rooms and rent per bed</legend>
        <ol>
          {rooms.map((room, index) => (
            <PgRoomCard
              key={room.id}
              room={room}
              index={index}
              onChange={(patch) => setRoom(room.id, patch)}
              onRemove={() => update({ pgRooms: rooms.filter((other) => other.id !== room.id) })}
            />
          ))}
        </ol>
        {rooms.length < MAX_PG_ROOMS ? (
          <button
            type="button"
            className="property-outline-button"
            onClick={() =>
              update({ pgRooms: [...rooms, newPgRoom(rooms.length === 0 ? '2' : '1')] })
            }
          >
            {rooms.length === 0 ? 'Add a kind of room' : 'Add another kind of room'}
          </button>
        ) : null}
        {errors.pgRooms ? (
          <p id="post-pg-rooms-error" className="property-post-error" role="alert">
            {errors.pgRooms}
          </p>
        ) : null}
      </fieldset>

      <CheckGroup
        name="meals"
        legend="Meals provided"
        options={MEAL_OPTIONS}
        values={draft.meals}
        onChange={(meals) => update({ meals })}
        hint="Leave all unticked if food is not provided."
      />
      {ask.weekendMeals ? (
        <CheckGroup
          name="weekendMeals"
          legend="Weekend meals"
          options={WEEKEND_MEAL_OPTIONS}
          values={draft.weekendMeals}
          onChange={(weekendMeals) => update({ weekendMeals })}
        />
      ) : null}

      <TextField
        id="post-deposit"
        label="Security deposit"
        prefix="₹"
        inputMode="numeric"
        value={draft.deposit}
        onChange={(text) => update({ deposit: moneyText(text) })}
        error={errors.deposit}
        optional
      />
      <ChoiceGroup
        name="furnishing"
        legend="Furnishing"
        options={FURNISHING_OPTIONS}
        value={draft.furnishing}
        onChange={(furnishing) => update({ furnishing })}
        optional
      />
      <ChoiceGroup
        name="parking"
        legend="Parking"
        options={PARKING_OPTIONS}
        value={draft.parking}
        onChange={(parking) => update({ parking })}
        optional
      />

      <h2 className="property-post-subhead">Shared spaces and services</h2>
      <CheckGroup
        name="commonAreas"
        legend="Common areas"
        options={COMMON_AREA_OPTIONS}
        values={draft.commonAreas}
        onChange={(commonAreas) => update({ commonAreas })}
      />
      <CheckGroup
        name="pgServices"
        legend="Services"
        options={PG_SERVICE_OPTIONS}
        values={draft.pgServices}
        onChange={(pgServices) => update({ pgServices })}
      />

      <h2 className="property-post-subhead">Who runs it</h2>
      <ChoiceGroup
        name="pgManagedBy"
        legend="The PG is run by"
        options={MANAGED_BY_OPTIONS}
        value={draft.pgManagedBy}
        onChange={(pgManagedBy) => update({ pgManagedBy })}
        optional
      />
      <ChoiceGroup
        name="managerOnSite"
        legend="Manager lives on site"
        options={YES_NO}
        value={draft.isManagerOnSite}
        onChange={(isManagerOnSite) => update({ isManagerOnSite })}
        optional
      />
    </>
  );
}
