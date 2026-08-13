import { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router';
import { LoginForm } from './components/LoginForm';
import { UserOnboardingWizard } from './components/UserOnboardingWizard';
import { Card } from '@buybuild/ui/Card';
import { Button } from '@buybuild/ui/Button';
import { Badge } from '@buybuild/ui/Badge';
import { setSession } from '../../lib/sessionStore';
import type { UserProfile, BuyerRole } from './types';

export function AuthPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [selectedRole, setSelectedRole] = useState<BuyerRole>('home_builder');

  const mode = searchParams.get('mode') || 'login';

  useEffect(() => {
    document.title =
      mode === 'onboarding'
        ? 'User Onboarding & Personalization — Buy N Build'
        : 'Sign In / Register — Buy N Build';
  }, [mode]);

  // Where RequireAuth sent the visitor from, so sign-in returns them there.
  // Only same-site paths are honoured — an absolute URL here would be an open
  // redirect straight out of the app.
  const redirectParam = searchParams.get('redirect');
  const safeRedirect =
    redirectParam && redirectParam.startsWith('/') && !redirectParam.startsWith('//')
      ? redirectParam
      : null;

  const handleLoginSuccess = (signedInUser: UserProfile, isNewUser?: boolean) => {
    setUser(signedInUser);
    setSession(signedInUser);
    if (isNewUser || !signedInUser.isOnboarded) {
      setSearchParams({ mode: 'onboarding' });
      return;
    }
    if (safeRedirect) {
      navigate(safeRedirect, { replace: true });
    }
  };

  const handleStartOnboarding = (role?: BuyerRole) => {
    if (role) setSelectedRole(role);
    setSearchParams({ mode: 'onboarding' });
  };

  const handleCompleteOnboarding = (completedUser: UserProfile) => {
    setUser(completedUser);
    setSession(completedUser);
    navigate(safeRedirect ?? '/account');
  };

  const handleBackToLogin = () => {
    setSearchParams({ mode: 'login' });
  };

  return (
    <div
      className="py-12 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto min-h-[70vh]"
      data-testid="auth-page"
    >
      {/* View 1: Login Form */}
      {mode === 'login' && !user && (
        <LoginForm onLoginSuccess={handleLoginSuccess} onStartOnboarding={handleStartOnboarding} />
      )}

      {/* View 2: User Onboarding Wizard */}
      {mode === 'onboarding' && (
        <UserOnboardingWizard
          initialRole={selectedRole}
          onCompleteOnboarding={handleCompleteOnboarding}
          onBackToLogin={handleBackToLogin}
        />
      )}

      {/* View 3: Authenticated User Active State View */}
      {mode === 'login' && user && (
        <Card className="p-8 max-w-md mx-auto text-center space-y-6 shadow-xl border border-slate-200 bg-white">
          <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-800 text-3xl font-black mx-auto flex items-center justify-center">
            ✓
          </div>

          <div className="space-y-1">
            <Badge
              variant="secondary"
              className="bg-emerald-100 text-emerald-900 font-black text-[10px]"
            >
              AUTHENTICATED USER
            </Badge>
            <h1 className="font-heading font-black text-2xl text-slate-900">{user.name}</h1>
            <p className="text-xs text-slate-500 font-medium">{user.email || user.phone}</p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-left space-y-2 text-xs font-semibold text-slate-700">
            <div className="flex justify-between border-b border-slate-200 pb-1.5">
              <span>Account Role:</span>
              <span className="font-extrabold text-amber-900 uppercase">
                {user.role.replace('_', ' ')}
              </span>
            </div>
            <div className="flex justify-between border-b border-slate-200 pb-1.5">
              <span>Market City:</span>
              <span className="font-bold text-slate-900">{user.city}</span>
            </div>
            <div className="flex justify-between">
              <span>Personalization Status:</span>
              <span className="font-bold text-emerald-700">
                {user.isOnboarded ? '✓ Completed' : 'Pending Wizard'}
              </span>
            </div>
          </div>

          <div className="space-y-3 pt-2">
            <Button
              variant="primary"
              onClick={() => navigate('/account')}
              className="w-full bg-amber-500 hover:bg-amber-600 text-brand-ink font-black text-xs py-3 border-none"
            >
              Open Account Dashboard →
            </Button>
            <Button
              variant="outline"
              onClick={() => setSearchParams({ mode: 'onboarding' })}
              className="w-full text-xs font-bold"
            >
              Re-run Personalization Wizard
            </Button>
            <button
              type="button"
              onClick={() => setUser(null)}
              className="text-xs font-bold text-slate-500 hover:text-slate-800 underline block w-full cursor-pointer pt-1"
            >
              Sign Out / Switch Account
            </button>
          </div>
        </Card>
      )}
    </div>
  );
}
