import { useEffect, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { HeldSession, useRefusedUserId, useSession, type Session } from '../stores/session.store';
import { SignInDialog } from './SignInDialog';

/**
 * Keeps an open page someone has typed on when the server refuses its session:
 * sign-in is offered over it instead of the page being replaced. A sign-out
 * still replaces it, and another account gets a fresh page.
 */
export function KeepOnRefusal({
  children,
  signedOut,
  isOneForm = false,
  isStaffPage = false,
}: {
  children: ReactNode;
  signedOut: ReactNode;
  /** One form over several addresses: moving between them keeps it. Otherwise another address is another page. */
  isOneForm?: boolean;
  /** It shows other people's details, so it is out of sight until the same person signs in. */
  isStaffPage?: boolean;
}) {
  const live = useSession();
  const refused = useRefusedUserId();
  const { pathname } = useLocation();
  const [shown, setShown] = useState<{ session: Session; pathname: string } | null>(null);
  const [hasTyped, setHasTyped] = useState(false);
  useEffect(() => {
    const onInput = () => setHasTyped(true);
    document.addEventListener('input', onInput, true);
    return () => document.removeEventListener('input', onInput, true);
  }, []);
  const isHeld =
    !live &&
    hasTyped &&
    shown !== null &&
    (isOneForm || shown.pathname === pathname) &&
    refused === shown.session.user.id;
  // The same object for the same account, so no effect below reads again over what was typed.
  const isSame = live !== null && JSON.stringify(live) === JSON.stringify(shown?.session);
  const session = isHeld || isSame ? (shown?.session ?? null) : live;

  if (!session) return signedOut;
  if (shown?.session !== session || shown.pathname !== pathname) setShown({ session, pathname });

  return (
    <HeldSession value={session}>
      {/* Before the page, so its ids come ahead of any sign-in dialog the page has. */}
      {isHeld && <SignInAgain isRemembered={!isStaffPage} />}
      <div
        key={session.user.id}
        hidden={isHeld && isStaffPage}
        className={isHeld && isStaffPage ? undefined : 'contents'}
      >
        {children}
      </div>
    </HeldSession>
  );
}

function SignInAgain({ isRemembered }: { isRemembered: boolean }) {
  const [isOpen, setIsOpen] = useState(true);

  return (
    <>
      <div
        role="alert"
        className="fixed inset-x-4 bottom-20 z-40 mx-auto flex max-w-md flex-wrap items-center justify-center gap-3 rounded-xl border border-outline-variant bg-surface-container-lowest px-4 py-3 text-center text-sm font-bold text-on-surface shadow-card-hover md:bottom-4"
      >
        <p>Your session has ended. What you typed is still here.</p>
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="min-h-[44px] rounded-lg px-3 font-bold text-primary underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
        >
          Sign in
        </button>
      </div>
      <SignInDialog
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title="Sign in again to carry on"
        isRemembered={isRemembered}
        // Signing in ends the hold, which removes all of this.
        onSignedIn={() => undefined}
      />
    </>
  );
}
