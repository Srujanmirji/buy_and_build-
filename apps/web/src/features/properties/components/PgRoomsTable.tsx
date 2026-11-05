import type { PgRoomOption } from '@buybuild/contracts/types';
import { formatPropertyPrice } from '@buybuild/utils/formatters';
import { sharingLabel } from '../listing-facts';

/** A PG's kinds of room, cheapest first: what a bed costs and what comes with it. */
export function PgRoomsTable({ rooms }: { rooms: readonly PgRoomOption[] }) {
  const sorted = [...rooms].sort((a, b) => a.rentPaise - b.rentPaise);
  const hasCounts = rooms.some((room) => room.bedsAvailable != null);

  return (
    <div className="property-pg-rooms">
      <table>
        <caption>Rooms and rent</caption>
        <thead>
          <tr>
            <th scope="col">Room</th>
            <th scope="col">With</th>
            <th scope="col">Rent per bed</th>
            {hasCounts ? <th scope="col">Beds free</th> : null}
          </tr>
        </thead>
        <tbody>
          {sorted.map((room) => (
            <tr key={`${room.sharing}-${room.hasAttachedBath}-${room.hasAc}`}>
              <th scope="row">{sharingLabel(room.sharing)}</th>
              <td>
                {[room.hasAttachedBath ? 'Attached bath' : 'Shared bath', room.hasAc ? 'AC' : null]
                  .filter(Boolean)
                  .join(', ')}
              </td>
              <td>{formatPropertyPrice(room.rentPaise)} a month</td>
              {hasCounts ? <td>{room.bedsAvailable ?? '—'}</td> : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
