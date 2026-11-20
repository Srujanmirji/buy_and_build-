import { Button } from '@buybuild/ui/Button';
import {
  DEV_DEMO_USER_ID,
  getSession,
  setSession,
  signOut,
} from '../../../shared/stores/session.store';
import type { UserProfile } from '../../../shared/types/auth';

/**
 * Dev-only role switcher.
 *
 * There is no real auth yet, so signing in as admin meant hand-editing
 * localStorage from the DevTools console — which Chrome's anti-self-XSS guard
 * now blocks. This does the same thing with buttons.
 *
 * Only covers the two roles with no other way in. /account is reachable
 * through the real /auth OTP flow, so it is not duplicated here.
 *
 * The route is registered only when import.meta.env.DEV is true, so it is
 * absent from production builds. Delete this folder once real auth exists.
 */

const DEMO_USER: UserProfile = {
  id: DEV_DEMO_USER_ID,
  name: 'Demo User',
  phone: '9876543210',
  email: 'demo@buybuild.in',
  role: 'home_builder',
  city: 'Hyderabad',
  pincode: '500032',
  deliverySpeed: 'standard',
  interestedCategories: [],
  whatsappNotifications: false,
  isOnboarded: true,
  createdAt: '2026-01-01T00:00:00.000Z',
};

export function DevLoginPage() {
  const session = getSession();

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="max-w-lg w-full bg-white rounded-3xl border border-slate-200 p-8 space-y-5 shadow-sm">
        <h1 className="font-heading font-black text-2xl text-slate-900">Dev sign-in</h1>

        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700">
          Currently: {session ? `${session.user.name} (${session.role})` : 'signed out'}
        </div>

        <div className="space-y-3">
          <Button
            variant="primary"
            size="md"
            onClick={() => {
              setSession(DEMO_USER, 'admin');
              window.location.href = '/admin';
            }}
            className="w-full bg-slate-900 text-white font-black text-sm rounded-xl border-none"
          >
            Admin &rarr; admin panel
          </Button>

          <Button
            variant="primary"
            size="md"
            onClick={() => {
              // The workspace asks the server, so this only opens it for an
              // account that is an approved agent in the local database.
              setSession(DEMO_USER, 'buyer');
              window.location.href = '/agent/earnings';
            }}
            className="w-full bg-amber-500 text-brand-ink font-black text-sm rounded-xl border-none"
          >
            Approved agent &rarr; referral earnings
          </Button>

          <Button
            variant="primary"
            size="md"
            onClick={() => {
              // The onboarding form needs a signed-in account. Against an API
              // that does not know this demo user, the dev server opens it as
              // a preview that cannot save (see ListYourBusinessPage).
              setSession(DEMO_USER, 'buyer');
              window.location.href = '/services/become-a-provider';
            }}
            className="w-full bg-orange-500 text-white font-black text-sm rounded-xl border-none"
          >
            Professional &rarr; Join as a professional
          </Button>

          <Button
            variant="outline"
            size="md"
            onClick={() => {
              void signOut();
              window.location.href = '/dev-login';
            }}
            className="w-full font-bold text-sm rounded-xl text-rose-700 border-rose-300"
          >
            Sign out
          </Button>
        </div>
      </div>
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default DevLoginPage;
