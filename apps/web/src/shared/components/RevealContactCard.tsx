import { useState } from 'react';
import { Link } from 'react-router';
import { revealContact } from '../api/reveals.api';
import { ApiError } from '../api/problem';
import { getSession, useSession } from '../stores/session.store';
import { SignInDialog } from './SignInDialog';

interface RevealContactCardProps {
  subjectType: 'listing' | 'provider' | 'project';
  subjectCode: string;
  /** Where to come back to after signing in. */
  redirectTo: string;
  heading: string;
  /** Says what signing in is for, e.g. "Sign in to see the owner's number". */
  signInPrompt?: string;
  /** Who gets the buyer's details in return: "owner", "agent", "business". */
  sharesWith?: string;
  /** `inline` drops the frame and uses the page's own call-to-action style, for a card that already has one. */
  variant?: 'card' | 'inline';
}

/**
 * The one place contact reveal happens, for listings and providers alike.
 *
 * Both detail pages already promised that "each reveal counts against your
 * monthly allowance" while offering nothing but a sign-in link, and there was
 * no allowance to count against. Now there is, and the same rules apply to
 * both: the monthly allowance the admin sets, and re-opening something
 * already revealed is free.
 */
export function RevealContactCard(props: RevealContactCardProps) {
  // The router keeps this card when one listing opens another: what was revealed must not follow.
  return <ContactCard key={`${props.subjectType}:${props.subjectCode}`} {...props} />;
}

function ContactCard({
  subjectType,
  subjectCode,
  redirectTo,
  heading,
  signInPrompt = 'Sign in to see the contact number',
  sharesWith = 'owner',
  variant = 'card',
}: RevealContactCardProps) {
  const isInline = variant === 'inline';
  const session = useSession();
  const [phone, setPhone] = useState('');
  /** A listing's second number, given only with the first. */
  const [secondaryPhone, setSecondaryPhone] = useState('');
  const [remaining, setRemaining] = useState<number | null>(null);
  /** Who asked: the number is shown to that account only, while it is signed in. */
  const [revealedFor, setRevealedFor] = useState('');
  const [error, setError] = useState('');
  const [isRevealing, setIsRevealing] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);

  const isRevealed = phone !== '' && revealedFor === session?.user.id;

  const handleReveal = async () => {
    // From the store, not the render: straight after signing in, `session` here is still empty.
    const userId = getSession()?.user.id ?? '';
    setIsRevealing(true);
    setError('');
    try {
      const revealed = await revealContact(subjectType, subjectCode);
      setRevealedFor(userId);
      setPhone(revealed.phone);
      setSecondaryPhone(revealed.secondaryPhone ?? '');
      setRemaining(revealed.revealsRemaining);
    } catch (cause) {
      setError(
        cause instanceof ApiError && cause.code === 'OWNER_PREFERS_NO_AGENTS'
          ? 'This owner has asked not to be contacted by agents.'
          : cause instanceof Error
            ? cause.message
            : 'Could not reveal this contact.',
      );
    } finally {
      setIsRevealing(false);
    }
  };

  return (
    <div className={isInline ? '' : 'rounded-2xl border border-outline-variant p-5 mt-6'} id="contact">
      <h2 className={isInline ? 'sr-only' : 'font-heading font-black text-base text-on-surface'}>{heading}</h2>

      {!isRevealed && (
        <p className="text-sm text-on-surface-variant mt-1 leading-relaxed">
          Contact details are shown to signed-in buyers, and each reveal counts against your
          monthly allowance.{' '}
          {/* Said before the button, signed in or not: the pop-up reveals as soon as you sign in. */}
          <strong className="font-bold text-on-surface">
            Revealing shares your name and number with the {sharesWith}, so they can call you back.
          </strong>
        </p>
      )}

      {error && (
        <p role="alert" className="text-sm font-bold text-rose-700 mt-2">
          {error}
        </p>
      )}

      {isRevealed ? (
        <div className="mt-3" data-testid="revealed-contact">
          <a
            href={`tel:${phone}`}
            className="text-lg font-black text-on-surface no-underline hover:underline"
          >
            {phone}
          </a>
          {secondaryPhone !== '' && (
            <p className="text-sm text-on-surface-variant mt-1">
              Also{' '}
              <a
                href={`tel:${secondaryPhone}`}
                className="inline-flex min-h-[44px] items-center font-bold text-on-surface no-underline hover:underline tabular-nums"
              >
                {secondaryPhone}
              </a>
            </p>
          )}
          {remaining !== null && (
            <p className="text-xs text-on-surface-variant mt-1 font-semibold">
              {remaining} {remaining === 1 ? 'reveal' : 'reveals'} left this month.
            </p>
          )}
        </div>
      ) : session ? (
        <button
          type="button"
          onClick={() => void handleReveal()}
          disabled={isRevealing}
          className={
            isInline
              ? 'property-cta mt-3 w-full'
              : 'mt-3 min-h-11 px-5 py-2.5 bg-brand-ink hover:bg-slate-950 disabled:opacity-60 text-white text-xs font-extrabold rounded-xl transition-colors cursor-pointer border-none'
          }
        >
          {isRevealing ? 'Revealing…' : 'Reveal contact number'}
        </button>
      ) : (
        // A link, so it still works before the page's script has loaded; once
        // it has, signing in happens over the page and the number follows.
        <Link
          to={`/auth?redirect=${encodeURIComponent(redirectTo)}`}
          onClick={(event) => {
            event.preventDefault();
            setIsSigningIn(true);
          }}
          className={
            isInline
              ? 'property-cta mt-3 w-full'
              : 'inline-flex min-h-[44px] items-center mt-3 px-5 py-2.5 bg-brand-ink hover:bg-slate-950 text-white text-xs font-extrabold rounded-xl transition-colors no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container focus-visible:ring-offset-2'
          }
        >
          {signInPrompt}
        </Link>
      )}

      <SignInDialog
        isOpen={isSigningIn}
        onClose={() => setIsSigningIn(false)}
        title={signInPrompt}
        onSignedIn={() => {
          setIsSigningIn(false);
          // What they signed in for: the number, without a second click.
          void handleReveal();
        }}
      />
    </div>
  );
}
