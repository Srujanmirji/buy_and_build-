import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import {
  hasConsoleStaffAccess,
  useSession,
  type SessionRole,
} from '../../shared/stores/session.store';
import { KeepOnRefusal } from '../../shared/components/KeepOnRefusal';
import { MarketplaceIcon } from '../../shared/components/MarketplaceIcon';

interface RequireAuthProps {
  children: ReactNode;
  /** Omit to require any signed-in user. */
  role?: SessionRole | SessionRole[];
}

/**
 * Route guard for signed-in-only screens.
 *
 * This hides UI; it does not protect data. A determined visitor can bypass any
 * client-side check, so every privileged endpoint must enforce identity and
 * role again on the server, and must not send privileged data to an
 * unauthorised client in the first place. See shared/stores/session.store.ts.
 */
export function RequireAuth(props: RequireAuthProps) {
  const location = useLocation();
  const redirect = encodeURIComponent(location.pathname + location.search);

  return (
    <KeepOnRefusal
      signedOut={<Navigate to={`/auth?redirect=${redirect}`} replace />}
      isStaffPage={props.role !== undefined}
    >
      <Permitted {...props} />
    </KeepOnRefusal>
  );
}

function Permitted({ children, role }: RequireAuthProps) {
  const session = useSession();
  if (!session) return null;

  const allowedRoles = role ? [role].flat() : null;
  const isPermitted =
    !allowedRoles ||
    allowedRoles.includes(session.role) ||
    (allowedRoles.includes('admin') && hasConsoleStaffAccess(session));

  if (!isPermitted) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-4">
        <div
          role="alert"
          className="max-w-md w-full bg-surface-container-lowest rounded-3xl border border-error-container p-8 text-center space-y-3"
        >
          <div className="w-14 h-14 bg-error-container text-on-error-container rounded-full flex items-center justify-center mx-auto">
            <MarketplaceIcon name="lock" className="h-7 w-7" />
          </div>
          <h1 className="font-heading font-black text-xl text-on-surface">Not authorised</h1>
          <p className="text-sm text-on-surface-variant leading-relaxed">
            This area is restricted to Buy N Build operations staff. If you believe you should have
            access, contact your administrator.
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
