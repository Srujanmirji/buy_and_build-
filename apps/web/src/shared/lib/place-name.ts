/**
 * "Vidyanagar, Hubballi" — but "Dharwad Vidyagiri", not "Dharwad Vidyagiri,
 * Dharwad": India Post names many areas after their town.
 */
export function placeName(locality: string, city: string): string {
  const escaped = city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^${escaped}(\\s|$)`, 'i').test(locality.trim()) ? locality : `${locality}, ${city}`;
}
