import { router } from 'expo-router';
import { useBlockedPeople } from '@/features/reveals/useBlocks';
import { IconRow } from './IconRow';

/** Blocked people, a row in Account's settings (App Review 1.2), with how many. */
export function BlockedRow({ userId }: { userId: string }) {
  const people = useBlockedPeople(userId);
  // Nothing until the answer is in: "None" while loading could be false.
  const count = people.data?.items.length;
  const words = count === undefined ? undefined : count === 0 ? 'None' : `${count} ${count === 1 ? 'person' : 'people'}`;

  return <IconRow icon="block" title="Blocked people" detail={words} onPress={() => router.push('/blocked')} />;
}
