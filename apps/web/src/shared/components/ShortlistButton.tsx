import { useState } from 'react';
import { useSession } from '../stores/session.store';
import { setSaved, useShortlist } from '../stores/shortlist.store';
import { MarketplaceIcon } from './MarketplaceIcon';
import { SignInDialog } from './SignInDialog';
import { ICON_TIP } from '../lib/icon-tip';

interface ShortlistButtonProps {
  listingCode: string;
  /** The listing's title, so a screen reader hears which one it saves. */
  title: string;
  /** An icon over a photo, or a labelled button beside the price. */
  variant?: 'overlay' | 'inline';
  /** The overlay icon's own look, where a card has one. */
  className?: string;
}

const SIGN_IN_PROMPT = 'Sign in to save properties';

/**
 * Save a listing to come back to. Signed out, it asks for sign-in over the
 * page and saves straight after, so the click is not lost.
 */
export function ShortlistButton({
  listingCode,
  title,
  variant = 'overlay',
  className,
}: ShortlistButtonProps) {
  const session = useSession();
  const { codes } = useShortlist();
  const isSaved = codes.has(listingCode);
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);

  async function change(next: boolean) {
    setError('');
    setIsBusy(true);
    try {
      await setSaved(listingCode, next);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save this property.');
    } finally {
      setIsBusy(false);
    }
  }

  const heart = (
    <MarketplaceIcon
      name="heart"
      className={`h-5 w-5 ${isSaved && !className ? 'fill-current text-primary-container' : ''}`}
    />
  );

  return (
    <div className={variant === 'overlay' ? 'absolute top-2 right-2' : 'relative inline-block'}>
      {variant === 'overlay' ? (
        // Icon only, so the name stays fixed and the state is aria-pressed.
        <button
          type="button"
          aria-label={`Save ${title}`}
          data-tip={isSaved ? 'Saved' : 'Save'}
          aria-pressed={isSaved}
          disabled={isBusy}
          onClick={() => (session ? void change(!isSaved) : setIsSigningIn(true))}
          className={`relative ${ICON_TIP} ${
            className ??
            'h-11 w-11 rounded-full bg-white/90 text-on-surface shadow-md flex items-center justify-center cursor-pointer transition-colors hover:bg-white disabled:cursor-wait'
          }`}
        >
          {heart}
        </button>
      ) : (
        // The visible words carry the state, so they are the whole name.
        <button
          type="button"
          disabled={isBusy}
          onClick={() => (session ? void change(!isSaved) : setIsSigningIn(true))}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-outline-variant px-4 text-sm font-black text-on-surface cursor-pointer transition-colors hover:bg-surface-container-low disabled:cursor-wait"
        >
          {heart}
          {isSaved ? 'Saved' : 'Save property'}
        </button>
      )}

      {error && (
        <p
          role="alert"
          className="absolute right-0 top-full mt-1 w-56 rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white shadow-md z-10"
        >
          {error}
        </p>
      )}

      {isSigningIn && (
        <SignInDialog
          isOpen
          onClose={() => setIsSigningIn(false)}
          title={SIGN_IN_PROMPT}
          onSignedIn={() => {
            setIsSigningIn(false);
            // What they signed in for: the save, without a second click.
            void change(true);
          }}
        />
      )}
    </div>
  );
}
