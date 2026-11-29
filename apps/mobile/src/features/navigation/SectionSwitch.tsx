import { Segmented } from '@/features/ui/Segmented';
import { goToSection } from './goToSection';
import { SECTIONS, type SectionId } from './sections';

/**
 * Properties | Materials | Services, at the top of the Materials and Services
 * homes (DESIGN.md, Navigation). Choosing another section swaps the tab bar.
 */
export function SectionSwitch({ current }: { current: SectionId }) {
  return (
    <Segmented
      options={SECTIONS}
      selected={current}
      onSelect={(section) => goToSection(current, section)}
      accessibilityLabel="Section"
    />
  );
}
