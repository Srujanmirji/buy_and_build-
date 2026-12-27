import { goToSection } from '@/features/navigation/goToSection';
import { IconRow, RowsCard } from './IconRow';

/** "Need materials or a home?": the ways to the other two sections. */
export function HomeTiles() {
  return (
    <RowsCard>
      <IconRow
        icon="lorry"
        title="Materials"
        subtitle="Compare shop prices"
        onPress={() => goToSection('services', 'materials')}
      />
      <IconRow
        icon="home"
        title="Homes"
        subtitle="Buy or rent nearby"
        onPress={() => goToSection('services', 'properties')}
      />
    </RowsCard>
  );
}
