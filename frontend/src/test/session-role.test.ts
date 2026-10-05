import { describe, expect, test, beforeEach } from 'vitest';
import { clearSession, getSession, setSession } from '../lib/sessionStore';
import type { UserProfile } from '../features/auth/types';

const USER = { id: 'u1', name: 'Ravi', phone: '9876543210' } as UserProfile;

describe('the roles a browser session can hold', () => {
  beforeEach(() => clearSession());

  /**
   * The failure this guards: `SessionRole` was `buyer | admin` while the server
   * had four roles, and `getSession` treats an unknown role as corrupt storage.
   * A driver signing in got no session, on every page load, with nothing said.
   */
  test.each(['buyer', 'agent', 'admin', 'driver'] as const)(
    'a %s stays signed in',
    (role) => {
      setSession(USER, role);

      expect(getSession()?.role).toBe(role);
    },
  );

  test('a role the server would never issue is treated as tampering', () => {
    // Storage is user-writable, so this is untrusted input rather than a value
    // that arrived intact.
    localStorage.setItem(
      'buybuild_session_v1',
      JSON.stringify({ user: USER, role: 'superadmin' }),
    );

    expect(getSession()).toBeNull();
  });
});
