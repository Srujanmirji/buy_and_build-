import { router } from 'expo-router';
import { useBlockedPeople } from '@/features/reveals/useBlocks';
import { DisclosureRow } from '@/features/ui/DisclosureRow';
import { CardLine } from './RowCard';

/** Blocked people, a row in Account's settings (App Review 1.2), with how many. */
export function BlockedRow({ userId }: { userId: string }) {
  const people = useBlockedPeople(userId);
  // Nothing until the answer is in: "None" while loading could be false.
  const count = people.data?.items.length;

  return (
    <CardLine>
      <DisclosureRow
        title="Blocked people"
        value={count === undefined ? undefined : count === 0 ? 'None' : String(count)}
        onPress={() => router.push('/blocked')}
      />
    </CardLine>
  );
}
