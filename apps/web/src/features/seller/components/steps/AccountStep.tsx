import { useState } from 'react';
import { Button } from '@buybuild/ui/Button';
import { formatPhone } from '@buybuild/utils/formatters';
import type { SellerAccountForm } from '../../types';
import { MarketplaceIcon } from '../../../../shared/components/MarketplaceIcon';
import { SignInDialog } from '../../../../shared/components/SignInDialog';
import { useSession } from '../../../../shared/stores/session.store';

interface AccountStepProps {
  onNext: (data: SellerAccountForm) => void;
}

/**
 * Who is applying: the signed-in account, and nothing typed here.
 *
 * This step used to ask for a name, phone, email and password, and "verified"
 * the phone against any six characters without sending a code. None of it
 * left the browser: the application is submitted by the signed-in account,
 * whose number was verified by a real code at sign-in. Somebody not signed in
 * filled in six steps and was refused at the last one.
 */
export function AccountStep({ onNext }: AccountStepProps) {
  const session = useSession();
  const [isSignInOpen, setIsSignInOpen] = useState(false);

  if (!session) {
    return (
      <div className="space-y-6" data-testid="step-account">
        <div className="border-b border-slate-200 pb-4">
          <h2 className="font-heading font-black text-2xl text-slate-900">Sign in to apply</h2>
          <p className="text-xs text-slate-500 font-medium mt-1">
            Your seller application belongs to your Buy &amp; Build account. We send a code to your
            phone to confirm the number is yours.
          </p>
        </div>

        <Button
          type="button"
          variant="primary"
          onClick={() => setIsSignInOpen(true)}
          className="text-xs font-black bg-amber-500 hover:bg-amber-600 text-brand-ink px-6 border-none"
        >
          Sign in with your phone
        </Button>

        <SignInDialog
          isOpen={isSignInOpen}
          onClose={() => setIsSignInOpen(false)}
          title="Sign in to apply as a seller"
          onSignedIn={() => setIsSignInOpen(false)}
        />
      </div>
    );
  }

  const { name, phone } = session.user;

  return (
    <div className="space-y-6" data-testid="step-account">
      <div className="border-b border-slate-200 pb-4">
        <h2 className="font-heading font-black text-2xl text-slate-900">Your account</h2>
        <p className="text-xs text-slate-500 font-medium mt-1">
          This application will be sent from the account you are signed in to.
        </p>
      </div>

      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
        <div>
          <dt className="text-slate-500 font-medium">Name</dt>
          <dd className="font-bold text-slate-900">{name}</dd>
        </div>
        <div>
          <dt className="text-slate-500 font-medium">Mobile number</dt>
          <dd className="font-bold text-slate-900 flex items-center gap-2">
            {formatPhone(phone)}
            <span className="inline-flex items-center text-emerald-800">
              <MarketplaceIcon name="check" className="mr-1 h-3.5 w-3.5" />
              Verified at sign-in
            </span>
          </dd>
        </div>
      </dl>

      <div className="flex justify-end pt-6 border-t border-slate-200">
        <Button
          type="button"
          variant="primary"
          size="sm"
          onClick={() => onNext({ fullName: name, mobile: phone })}
          className="text-xs font-black bg-amber-500 hover:bg-amber-600 text-brand-ink px-6 border-none"
        >
          Continue →
        </Button>
      </div>
    </div>
  );
}
