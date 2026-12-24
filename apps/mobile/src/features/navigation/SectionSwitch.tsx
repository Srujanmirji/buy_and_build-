import { Segmented } from '@/features/ui/Segmented';
import { goToSection } from './goToSection';
import { SECTIONS, type SectionId } from './sections';

/**
 * Properties | Materials | Services, at the top of each section's
 * home (DESIGN.md, Navigation). Choosing another section swaps the tab bar.
 */
export function SectionSwitch({ current, isOnPhoto = false }: { current: SectionId; isOnPhoto?: boolean }) {
  return (
    <Segmented
      options={SECTIONS}
      selected={current}
      onSelect={(section) => goToSection(current, section)}
      accessibilityLabel="Section"
      isOnPhoto={isOnPhoto}
    />
  );
}
