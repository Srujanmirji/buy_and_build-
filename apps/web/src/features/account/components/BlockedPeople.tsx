import { useEffect, useRef, useState } from 'react';
import type { BlockedPerson } from '@buybuild/contracts/types';
import { Card } from '@buybuild/ui/Card';
import { fetchBlockedPeople, unblockUser } from '../../../shared/api/blocks.api';

/**
 * The people this account has blocked, and the way back (App Review 1.2).
 *
 * Each row is named by what the user was shown where they blocked: a buyer's or
 * a listing poster's short name, or the business, project or builder.
 */
export function BlockedPeople() {
  const [people, setPeople] = useState<BlockedPerson[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState('');
  const noticeRef = useRef<HTMLParagraphElement>(null);
  // The Unblock button that was pressed goes with its row.
  useEffect(() => {
    if (notice) noticeRef.current?.focus();
  }, [notice, people]);

  useEffect(() => {
    let isCurrent = true;
    fetchBlockedPeople()
      .then((found) => {
        if (isCurrent) setPeople(found);
      })
      .catch((cause: unknown) => {
        if (isCurrent) setError(cause instanceof Error ? cause.message : 'Could not load the people you blocked.');
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, []);

  const unblock = async (person: BlockedPerson) => {
    setRowErrors(({ [person.id]: _cleared, ...rest }) => rest);
    try {
      await unblockUser(person.id);
      setPeople((current) => current.filter((item) => item.id !== person.id));
      setNotice(`Unblocked ${person.label}.`);
    } catch (cause) {
      setRowErrors((current) => ({
        ...current,
        [person.id]: cause instanceof Error ? cause.message : 'Could not unblock them.',
      }));
    }
  };

  return (
    <section aria-labelledby="blocked-heading" className="space-y-3 mt-8" id="blocked">
      <h2 id="blocked-heading" className="font-heading font-black text-lg text-on-surface">
        Blocked people
      </h2>
      <p className="text-sm text-on-surface-variant">
        People you block can’t newly get your number, send you enquiries or see your requirements. A
        block from Leads or a page hides their leads, one from your board hides posts like that one,
        and one on a response hides their responses. They are not told.
      </p>
      {notice ? (
        <p ref={noticeRef} tabIndex={-1} role="status" className="text-sm font-bold text-on-surface">
          {notice}
        </p>
      ) : null}

      {isLoading ? (
        <Card>
          <div aria-busy="true" aria-label="Loading blocked people" className="space-y-3 py-2 min-h-[5rem]">
            <div className="h-4 w-2/3 rounded bg-surface-container-low" />
            <div className="h-4 w-1/2 rounded bg-surface-container-low" />
          </div>
        </Card>
      ) : error ? (
        <Card>
          <p role="alert" className="text-sm font-bold text-error py-6 text-center">
            {error}
          </p>
        </Card>
      ) : people.length === 0 ? (
        <Card>
          <p className="text-sm text-on-surface-variant py-6 text-center">
            You haven’t blocked anyone. You can block a buyer from your Leads, the person behind a
            listing, project, builder or business from its page, or the person behind a requirement or a
            response to yours.
          </p>
        </Card>
      ) : (
        <ul className="space-y-2" data-testid="blocked-people">
          {people.map((person) => (
            <li key={person.id}>
              <Card padding="none" className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-heading font-bold text-sm text-on-surface break-words">{person.label}</p>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    Blocked on {new Date(person.blockedAt).toLocaleDateString('en-IN')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void unblock(person)}
                  aria-label={`Unblock ${person.label}`}
                  className="min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-bold text-on-surface cursor-pointer bg-transparent hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
                >
                  Unblock
                </button>
                {rowErrors[person.id] ? (
                  <p role="alert" className="basis-full text-xs font-bold text-error">
                    {rowErrors[person.id]}
                  </p>
                ) : null}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
