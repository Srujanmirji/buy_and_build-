export type ContactState =
  | { status: 'locked' }
  | { status: 'unlocked'; phone: string; revealQuotaRemaining?: number }
  | { status: 'public'; phone: string };

export interface ContactPanelProps {
  contactState: ContactState;
  ownerName: string;
  ownerRole?: string;
  onReveal?: () => void;
  variant?: 'default' | 'compact';
  isRevealing?: boolean;
}

export function ContactPanel({
  contactState,
  ownerName,
  ownerRole = 'Listing Owner',
  onReveal,
  variant = 'default',
  isRevealing = false,
}: ContactPanelProps) {
  if (variant === 'compact') {
    return (
      <div className="contact-panel-compact" aria-busy={isRevealing}>
        {contactState.status === 'locked' ? (
          <>
            <p>Contact details are private.</p>
            <button type="button" onClick={onReveal} disabled={isRevealing}>
              {isRevealing ? 'Revealing contact…' : 'Reveal Contact Number'}
            </button>
          </>
        ) : (
          <>
            <p>{contactState.status === 'public' ? 'Public contact' : 'Contact unlocked'}</p>
            <a
              href={`tel:${contactState.phone}`}
              aria-label={`Call ${ownerName}: ${contactState.phone}`}
            >
              {contactState.phone}
            </a>
            {contactState.status === 'unlocked' &&
              contactState.revealQuotaRemaining !== undefined && (
                <p>{contactState.revealQuotaRemaining} reveals remaining this month</p>
              )}
          </>
        )}
      </div>
    );
  }

  if (contactState.status === 'locked') {
    return (
      <div className="bg-surface-container-lowest p-6 rounded-2xl border border-outline-variant shadow-card text-center">
        <div className="w-12 h-12 bg-secondary-container/20 text-on-secondary-container rounded-full flex items-center justify-center mx-auto mb-3 text-lg font-bold">
          🔒
        </div>
        <h3 className="text-lg font-bold text-on-surface mb-1">{ownerName}</h3>
        <p className="text-xs text-on-surface-variant mb-4">{ownerRole}</p>
        <div className="bg-surface p-4 rounded-xl border border-outline-variant mb-4 text-xs text-on-surface-variant">
          Contact details gated. Unlock contact to view verified phone number.
        </div>
        <button
          type="button"
          onClick={onReveal}
          className="w-full min-h-[44px] px-4 py-2.5 bg-secondary-container hover:bg-secondary-fixed-dim text-on-secondary-container font-bold text-sm rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary-container cursor-pointer"
        >
          Reveal Contact Number
        </button>
      </div>
    );
  }

  return (
    <div className="bg-surface-container-lowest p-6 rounded-2xl border border-outline-variant shadow-card">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h3 className="text-lg font-bold text-on-surface">{ownerName}</h3>
          <p className="text-xs text-on-surface-variant">{ownerRole}</p>
        </div>
        <span className="px-2.5 py-1 bg-primary-container/10 text-primary-container text-xs font-semibold rounded-full border border-primary-container/20">
          {contactState.status === 'public' ? 'Public Contact' : 'Unlocked Contact'}
        </span>
      </div>

      <div className="bg-surface-container-low p-4 rounded-xl border border-outline-variant mb-4">
        <p className="text-xs text-on-surface-variant mb-1 font-medium">Verified Phone Number</p>
        <p className="text-lg font-bold text-primary-container tracking-wider">
          {contactState.phone}
        </p>
        {contactState.status === 'unlocked' &&
          typeof contactState.revealQuotaRemaining === 'number' && (
            <p className="text-xs text-on-surface-variant mt-1">
              Monthly quota remaining: {contactState.revealQuotaRemaining} reveals
            </p>
          )}
      </div>

      <a
        href={`tel:${contactState.phone}`}
        className="w-full min-h-[44px] px-4 py-2.5 bg-primary-container hover:bg-primary-fixed-dim text-on-primary-container font-bold text-sm rounded-xl transition-colors inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
      >
        Call {ownerName}
      </a>
    </div>
  );
}
