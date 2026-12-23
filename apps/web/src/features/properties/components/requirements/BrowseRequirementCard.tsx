import { useState } from 'react';
import type { BlockedPerson, BuyerRequirementForSeller } from '@buybuild/contracts/types';
import { formatPhone } from '@buybuild/utils/formatters';
import { reportRequirement } from '../../../../shared/api/reports.api';
import { CONTENT_REASONS, ReportOrBlock } from '../../../../shared/components/ReportOrBlock';
import { RequirementFacts, requirementTitle } from './RequirementFacts';
import { RespondForm } from './RespondForm';

interface BrowseRequirementCardProps {
  requirement: BuyerRequirementForSeller;
  onResponded: (id: string, buyerPhone: string | null) => void;
  onStale: (message: string) => void;
  onBlocked: (person: BlockedPerson) => void;
}

/**
 * Someone else's requirement, for a lister. The buyer's number appears only
 * when the API returned it: after this lister responded, and only if the buyer
 * chose to share it. It stays in component state; it is never put in a link
 * (other than the call link the lister presses), storage or a log.
 */
export function BrowseRequirementCard({ requirement, onResponded, onStale, onBlocked }: BrowseRequirementCardProps) {
  const [isResponding, setIsResponding] = useState(false);
  // Focus moves to the confirmation only after this visit's response, not for cards that arrive already answered.
  const [justResponded, setJustResponded] = useState(false);
  const heading = `heading-${requirement.id}`;

  const posted = new Date(requirement.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <li className="requirements-item" aria-labelledby={heading}>
      <div>
        <h2 id={heading}>{requirementTitle(requirement)}</h2>
        <p className="requirements-meta">
          <span>Posted {posted}</span>
        </p>
      </div>

      <RequirementFacts facts={requirement} />

      {requirement.hasResponded ? (
        <p role="status" tabIndex={-1} ref={(note) => (justResponded ? note?.focus() : undefined)}>
          You responded.{' '}
          {requirement.buyerPhone ? (
            <>
              The buyer shared their number:{' '}
              <a className="requirements-phone" href={`tel:${requirement.buyerPhone.replace(/[^+\d]/g, '')}`}>
                {formatPhone(requirement.buyerPhone)}
              </a>
            </>
          ) : (
            'There is no number to show you. The buyer will see your response in the app.'
          )}
        </p>
      ) : isResponding ? (
        <RespondForm
          requirementId={requirement.id}
          onResponded={(result) => {
            setIsResponding(false);
            setJustResponded(true);
            onResponded(requirement.id, result.buyerPhone);
          }}
          onStale={onStale}
          onCancel={() => setIsResponding(false)}
        />
      ) : (
        <div className="requirements-actions">
          <button type="button" data-tone="primary" onClick={() => setIsResponding(true)}>
            Respond<span className="sr-only"> to {requirementTitle(requirement)}</span>
          </button>
        </div>
      )}

      <ReportOrBlock
        noun="post"
        about={`${requirementTitle(requirement)}, posted ${posted}`}
        className=""
        report={{ reasons: CONTENT_REASONS, send: (body) => reportRequirement(requirement.id, body) }}
        block={{
          from: 'requirement',
          ref: requirement.id,
          whom: 'the person who posted it',
          effect:
            'Posts like this one from them leave your board. They can’t newly get your number, send you enquiries or see your requirements. They are not told, and your Leads don’t change.',
          onBlocked,
        }}
      />
    </li>
  );
}
