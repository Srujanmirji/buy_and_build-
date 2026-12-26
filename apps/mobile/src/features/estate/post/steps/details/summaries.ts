import type { FurnishingItems } from '@buybuild/contracts/types';
import { FURNISHING_ITEMS } from '@buybuild/utils/listing-form/furnishing-items';
import { roomBedsProblem } from '@buybuild/utils/listing-form/post-living';
import { SHARING_OPTIONS, type PgRoomDraft } from '@buybuild/utils/listing-form/post-property';

/** The one-line answers a closed row or card shows. Pure, so they are tested without a phone. */

/** "Lights, wardrobes", or "Fans, light + 2 more". Nothing counted says nothing. */
export function includedValue(items: FurnishingItems): string {
  const names = FURNISHING_ITEMS.flatMap(({ value, label }) => {
    const count = items[value] ?? 0;
    if (count <= 0) return [];
    return count > 1 && !label.endsWith('s') ? [`${label}s`] : [label];
  });
  // Only the first word keeps its capital; "TV" and "AC" keep both of theirs.
  const shown = names.slice(0, 2).map((name, index) => (index === 0 || name[1] === name[1]?.toUpperCase() ? name : name.toLowerCase()));
  const rest = names.length - shown.length;
  return rest > 0 ? `${shown.join(', ')} + ${rest} more` : shown.join(', ');
}

/** "Triple sharing, 9 beds, 2 free". */
export function roomLine(room: Pick<PgRoomDraft, 'sharing' | 'totalBeds' | 'beds'>): string {
  const sharing = SHARING_OPTIONS.find((option) => option.value === room.sharing)?.label;
  const beds = room.totalBeds && `${room.totalBeds} ${room.totalBeds === '1' ? 'bed' : 'beds'}`;
  return [sharing, beds, room.beds && `${room.beds} free`].filter(Boolean).join(', ');
}

/** "22 beds in all, 5 free": the rooms' beds added up, once every room says how many it has. */
export function bedsLine(rooms: readonly Pick<PgRoomDraft, 'totalBeds' | 'beds'>[]): string {
  if (rooms.length === 0 || rooms.some((room) => room.totalBeds === '')) return '';
  const total = rooms.reduce((sum, room) => sum + Number(room.totalBeds), 0);
  const free = rooms.every((room) => room.beds !== '') ? `, ${rooms.reduce((sum, room) => sum + Number(room.beds), 0)} free` : '';
  return `${total} ${total === 1 ? 'bed' : 'beds'} in all${free}`;
}

/**
 * The PG rooms drawn open: those already open, and any with a problem. A room
 * is not closed because its problem is mended: its field would go from under
 * the typing. The same set comes back when nothing is added.
 */
export function openedRooms(open: ReadonlySet<string>, rooms: readonly Pick<PgRoomDraft, 'id' | 'totalBeds'>[], isRefused: boolean): ReadonlySet<string> {
  const added = rooms.filter((room) => !open.has(room.id) && (isRefused || roomBedsProblem(room) !== undefined));
  return added.length === 0 ? open : new Set([...open, ...added.map((room) => room.id)]);
}
