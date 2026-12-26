import type { LabelledPhoto } from '../listingDisplay.ts';

export interface Room {
  /** Null is every photo. */
  label: string | null;
  count: number;
}

/** The filter pills over the photos: all, then each room the poster named. None when there is nothing to choose between. */
export function photoRooms(photos: readonly LabelledPhoto[]): Room[] {
  const labels = [...new Set(photos.flatMap(({ label }) => (label ? [label] : [])))];
  if (labels.length < 2) return [];
  return [
    { label: null, count: photos.length },
    ...labels.map((label) => ({ label, count: photos.filter((photo) => photo.label === label).length })),
  ];
}

/** A room's photos, each with its place among all of them, which is what the viewer opens on. */
export function photosOf(photos: readonly LabelledPhoto[], room: string | null): (LabelledPhoto & { index: number })[] {
  return photos.map((photo, index) => ({ ...photo, index })).filter((photo) => room === null || photo.label === room);
}
