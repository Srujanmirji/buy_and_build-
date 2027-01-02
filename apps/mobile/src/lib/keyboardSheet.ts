/** The bottom sheet's rules that need no phone to test. */

/** Dragged this far down, or flicked this fast after a real movement, a sheet asks to close. */
const CLOSE_DISTANCE = 120;
const FLICK_SPEED = 0.8;
const FLICK_DISTANCE = 24;

export function isDragToClose(distance: number, speed: number): boolean {
  return distance > CLOSE_DISTANCE || (distance > FLICK_DISTANCE && speed > FLICK_SPEED);
}

/** Where something is on the screen: its top edge and its height. */
interface Placed {
  top: number;
  height: number;
}

/** Space kept around the field being typed in. */
const FIELD_GAP = 16;

/**
 * How far to scroll so that `field` shows inside `view`: 0 when it does already. Something too tall
 * for it shows from its top, except a field that has just grown with its words, which shows its end.
 */
export function scrollToShow(field: Placed, view: Placed, hasGrown = false): number {
  const fromTop = field.top - FIELD_GAP - view.top;
  const pastEnd = field.top + field.height + FIELD_GAP - (view.top + view.height);
  if (hasGrown && field.height + 2 * FIELD_GAP > view.height) return pastEnd;
  return fromTop < 0 ? fromTop : Math.max(0, Math.min(pastEnd, fromTop));
}

/** The field being typed in: its height when last looked at, and whether its words have made it grow. */
export interface TypedField {
  field: unknown;
  height: number;
  hasGrown: boolean;
}

export function lookAtField(before: TypedField | null, field: unknown, height: number): TypedField {
  if (!before || before.field !== field) return { field, height, hasGrown: false };
  return { field, height, hasGrown: before.hasGrown || height > before.height };
}

/** A page's `StatusBarCover` shows once it has scrolled past 8. */
const COVERED_FROM = 9;

/**
 * Where to scroll to, to move `by`. `underClock` is how much of the scroll view lies under the
 * status bar: such a page rests at minus that, so any move goes far enough for the cover to show,
 * or its header would be left lying over the clock.
 */
export function scrollTarget(offset: number, by: number, underClock: number): number {
  return Math.max(underClock > 0 ? COVERED_FROM : 0, offset + by);
}

/**
 * iOS presents one `Modal` at a time from a page, and silently never shows one
 * asked for while another is up or still leaving. Top level sheets queue here.
 */
const line: object[] = [];
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

export function joinLine(sheet: object): void {
  line.push(sheet);
  changed();
}

export function leaveLine(sheet: object): void {
  const at = line.indexOf(sheet);
  if (at >= 0) line.splice(at, 1);
  changed();
}

export const isFirstInLine = (sheet: object): boolean => line[0] === sheet;

export function watchLine(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
