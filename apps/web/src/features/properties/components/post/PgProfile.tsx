import { formatPropertyPrice, parseRupeesToPaise } from '@buybuild/utils/formatters';
import {
  MAX_PG_ROOMS,
  MEAL_OPTIONS,
  PG_FOR_OPTIONS,
  PG_SUITABLE_OPTIONS,
  SHARING_OPTIONS,
  newPgRoom,
  type PgRoomDraft,
} from '../../post-property';
import type { StepProps } from './BasicsStep';
import { CheckGroup, ChoiceGroup, TextField } from './PostFields';

const money = (text: string) => text.replace(/[^\d,.]/g, '');
const digits = (text: string, max: number) => text.replace(/\D/g, '').slice(0, max);

/**
 * A PG's profile: who it takes and its beds. Each kind of room has its own
 * rent per bed, so "single with bath" and "twin" can be priced apart; the
 * cheapest is what search shows.
 */
export function PgProfile({ draft, errors, update }: StepProps) {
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

      <fieldset
        className="property-post-rooms"
        aria-describedby={errors.pgRooms ? 'post-pg-rooms-error' : undefined}
      >
        <legend>Rooms and rent per bed</legend>
        <ol>
          {rooms.map((room, index) => {
            const rent = parseRupeesToPaise(room.rent);
            return (
              <li key={room.id}>
                <div className="property-post-room-fields">
                  <div className="property-post-field">
                    <label htmlFor={`pg-sharing-${room.id}`}>Room {index + 1}</label>
                    <select
                      id={`pg-sharing-${room.id}`}
                      value={room.sharing}
                      onChange={(event) =>
                        setRoom(room.id, { sharing: event.target.value as PgRoomDraft['sharing'] })
                      }
                    >
                      {SHARING_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <TextField
                    id={`pg-rent-${room.id}`}
                    label="Rent per bed, a month"
                    prefix="₹"
                    inputMode="numeric"
                    value={room.rent}
                    onChange={(text) => setRoom(room.id, { rent: money(text) })}
                    hint={rent === null ? undefined : `${formatPropertyPrice(rent)} a bed`}
                  />
                  <TextField
                    id={`pg-beds-${room.id}`}
                    label="Beds free"
                    inputMode="numeric"
                    value={room.beds}
                    onChange={(text) => setRoom(room.id, { beds: digits(text, 3) })}
                    optional
                  />
                </div>
                <div className="property-post-room-extras">
                  <label className="property-post-check">
                    <input
                      type="checkbox"
                      checked={room.hasAttachedBath}
                      onChange={(event) =>
                        setRoom(room.id, { hasAttachedBath: event.target.checked })
                      }
                    />
                    <span>Attached bathroom</span>
                  </label>
                  <label className="property-post-check">
                    <input
                      type="checkbox"
                      checked={room.hasAc}
                      onChange={(event) => setRoom(room.id, { hasAc: event.target.checked })}
                    />
                    <span>AC</span>
                  </label>
                  <button
                    type="button"
                    className="property-post-textlink"
                    onClick={() =>
                      update({ pgRooms: rooms.filter((other) => other.id !== room.id) })
                    }
                  >
                    Remove<span className="sr-only"> room {index + 1}</span>
                  </button>
                </div>
              </li>
            );
          })}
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
        legend="Meals included"
        options={MEAL_OPTIONS}
        values={draft.meals}
        onChange={(meals) => update({ meals })}
        hint="Leave all unticked if food is not provided."
      />

      <TextField
        id="post-deposit"
        label="Security deposit"
        prefix="₹"
        inputMode="numeric"
        value={draft.deposit}
        onChange={(text) => update({ deposit: money(text) })}
        error={errors.deposit}
        optional
      />
    </>
  );
}
