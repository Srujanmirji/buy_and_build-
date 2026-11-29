import { router } from 'expo-router';
import { sectionMove, type SectionId } from './sections';

/** Switch to another section's tab bar, from the tiles or the section switch. */
export function goToSection(from: SectionId, to: SectionId): void {
  const move = sectionMove(from, to);
  if (move) router[move.method](move.href);
}
