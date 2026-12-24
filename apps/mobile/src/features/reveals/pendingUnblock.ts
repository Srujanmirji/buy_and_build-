import type { BlockedPerson } from '@buybuild/contracts/types';

/**
 * Unblock with Undo. The server cannot block someone again from this list
 * (a blocked person carries no `from` and `ref`), so the unblock is held on the
 * phone and Undo is simply not sending it. No timer, as with Saved homes:
 * nobody using a screen reader loses Undo before reaching it. It is sent on
 * the next unblock, or when the page is left or the app goes to the background.
 * A phone that dies first leaves them blocked, which is the safe way to fail.
 */
export function createPendingUnblock(
  send: (person: BlockedPerson) => void,
  show: (person: BlockedPerson | null) => void,
) {
  let held: BlockedPerson | null = null;
  const take = () => {
    const person = held;
    held = null;
    if (person !== null) show(null);
    return person;
  };
  const flush = () => {
    const person = take();
    if (person !== null) send(person);
  };

  return {
    start(person: BlockedPerson) {
      if (held?.id === person.id) return;
      flush();
      held = person;
      show(person);
    },
    undo: () => void take(),
    flush,
  };
}
