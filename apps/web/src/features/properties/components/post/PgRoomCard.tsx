import { formatPropertyPrice, parseRupeesToPaise } from '@buybuild/utils/formatters';
import { SHARING_OPTIONS, type PgRoomDraft } from '@buybuild/utils/listing-form/post-property';
import { ROOM_BEDS_MAX, ROOM_FACILITY_OPTIONS, roomBeds } from '@buybuild/utils/listing-form/post-living';
import { CheckGroup, TextField } from './PostFields';
import { digits, moneyText } from './post-inputs';

interface PgRoomCardProps {
  room: PgRoomDraft;
  index: number;
  onChange: (patch: Partial<PgRoomDraft>) => void;
  onRemove: () => void;
}

/** One kind of room in a PG: its sharing, rent per bed, beds and what is in it. */
export function PgRoomCard({ room, index, onChange, onRemove }: PgRoomCardProps) {
  const rent = parseRupeesToPaise(room.rent);
  const bedsWrong = room.totalBeds.trim() !== '' && roomBeds(room) === undefined;
  return (
    <li>
      <div className="property-post-room-fields">
        <div className="property-post-field">
          <label htmlFor={`pg-sharing-${room.id}`}>Room {index + 1}</label>
          <select
            id={`pg-sharing-${room.id}`}
            value={room.sharing}
            onChange={(event) => onChange({ sharing: event.target.value as PgRoomDraft['sharing'] })}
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
          onChange={(text) => onChange({ rent: moneyText(text) })}
          hint={rent === null ? undefined : `${formatPropertyPrice(rent)} a bed`}
        />
        <TextField
          id={`pg-total-beds-${room.id}`}
          label="Beds in all"
          inputMode="numeric"
          value={room.totalBeds}
          onChange={(text) => onChange({ totalBeds: digits(text, 3) })}
          error={bedsWrong ? `Enter 1 to ${ROOM_BEDS_MAX}, or leave it empty.` : undefined}
          optional
        />
        <TextField
          id={`pg-beds-${room.id}`}
          label="Beds free"
          inputMode="numeric"
          value={room.beds}
          onChange={(text) => onChange({ beds: digits(text, 3) })}
          optional
        />
      </div>
      <div className="property-post-room-extras">
        <label className="property-post-check">
          <input
            type="checkbox"
            checked={room.hasAttachedBath}
            onChange={(event) => onChange({ hasAttachedBath: event.target.checked })}
          />
          <span>Attached bathroom</span>
        </label>
        <label className="property-post-check">
          <input type="checkbox" checked={room.hasAc} onChange={(event) => onChange({ hasAc: event.target.checked })} />
          <span>AC</span>
        </label>
        <button type="button" className="property-post-textlink" onClick={onRemove}>
          Remove<span className="sr-only"> room {index + 1}</span>
        </button>
      </div>
      <CheckGroup
        name={`pg-facilities-${room.id}`}
        legend={`In room ${index + 1}`}
        options={ROOM_FACILITY_OPTIONS}
        values={room.facilities}
        onChange={(facilities) => onChange({ facilities })}
      />
    </li>
  );
}
