import {
  DELETION_ERASED,
  DELETION_FINAL,
  DELETION_KEPT,
  DELETION_TAKEN_DOWN,
} from '../../../shared/lib/account-deletion-copy';

const GROUPS = [
  { heading: 'Erased', items: DELETION_ERASED },
  { heading: 'Taken down', items: DELETION_TAKEN_DOWN },
  { heading: 'Kept, without your name', items: DELETION_KEPT },
] as const;

/** What deleting an account does: shown before confirming and on the public page. */
export function DeletionConsequences() {
  return (
    <div className="space-y-4">
      {GROUPS.map((group) => (
        <div key={group.heading}>
          <h3 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
            {group.heading}
          </h3>
          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm leading-relaxed text-on-surface">
            {group.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      ))}
      <p className="text-sm font-bold text-on-surface">{DELETION_FINAL}</p>
    </div>
  );
}
