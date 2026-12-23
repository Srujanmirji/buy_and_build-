import { useSyncExternalStore } from 'react';
import type { StaffRole } from '@buybuild/contracts/types';
import type { UserProfile } from '../types/auth';
import { lookupPincode } from '../api/geo.api';
import { announceBrowserListsChanged, COMPARE, RECENTLY_VIEWED, SAVED_SEARCHES } from '../lib/browser-lists';
import { clearCart } from './cart.store';
import { clearCheckoutAttempt } from './checkout-attempt.store';
import { getStoredPlace, hasChosenPlace, setProfilePlace } from './location.store';

/**
 * Single source of truth for "who is signed in".
 *
 * Before this existed, three flows each kept their own idea of authentication:
 * AuthPage held the user in local state that was discarded on navigation,
 * Header always rendered a static "Sign In", and the route guards had nothing
 * to read. Everything now reads from here.
 *
 * SECURITY — read before relying on this for anything:
 * This is a *client-side convenience only*. It decides what the UI renders,
 * never what a user is permitted to do. Anyone can edit localStorage or call
 * the router directly, so treating this as an access control mechanism would
 * be a mistake. Real enforcement belongs on the server: every privileged
 * endpoint must re-check identity and role, and privileged data must never be
 * sent to a client that has not been authorised server-side.
 *
 * When the backend lands, the session should move to an httpOnly cookie the
 * JS here cannot read, and this module should shrink to a cache of whatever
 * `GET /me` returns.
 */

const STORAGE_KEY = 'buybuild_session_v1';
const SESSION_CHANGED_EVENT = 'buybuild:session-changed';

/**
 * The account role, as the server issues it.
 *
 * This was `'buyer' | 'admin'` while those were the only two that existed.
 * `agent` (referral agents) and `driver` (delivery staff) arrived later, and
 * because `getSession` treats anything else as corrupt storage, one of them
 * signing in got no session at all and no explanation.
 */
export type SessionRole = 'buyer' | 'agent' | 'admin' | 'driver' | 'verifier';

const ROLES: readonly SessionRole[] = ['buyer', 'agent', 'admin', 'driver', 'verifier'];
const STAFF_ROLES: readonly StaffRole[] = [
  'head_admin',
  'finance',
  'moderator',
  'verifier',
  'catalogue_ops',
  'support',
];

function isRole(value: unknown): value is SessionRole {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}

function parseStaffRoles(value: unknown): StaffRole[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const clean = value.filter(
    (entry): entry is StaffRole =>
      typeof entry === 'string' && (STAFF_ROLES as readonly string[]).includes(entry),
  );
  return clean.length > 0 ? Array.from(new Set(clean)) : undefined;
}

/**
 * The effective console roles for a signed-in session.
 * Falls back to `head_admin` for legacy `role === 'admin'` sessions without an explicit list.
 */
export function effectiveSessionStaffRoles(session: Session | null | undefined): StaffRole[] {
  if (!session) return [];
  if (session.staffRoles && session.staffRoles.length > 0) return session.staffRoles;
  if (session.role === 'admin') return ['head_admin'];
  return [];
}

/** True when this session is permitted to enter the `/admin` Operations Console. */
export function hasConsoleStaffAccess(session: Session | null | undefined): boolean {
  return effectiveSessionStaffRoles(session).length > 0;
}

/**
 * The part of the profile kept in the browser: what the header, the sign-in
 * code and account deletion need. Email, GSTIN, address and the rest stay on
 * the server — localStorage outlives the session on a shared device and any
 * script on the page can read it.
 */
export type SessionUser = Pick<UserProfile, 'id' | 'name' | 'phone' | 'isOnboarded'>;

export interface Session {
  user: SessionUser;
  role: SessionRole;
  staffRoles?: StaffRole[];
}

/** The seller application in progress (features/seller/application-draft.ts). */
const SELLER_DRAFT_KEY = 'buybuild_seller_application_draft_v1';

/**
 * Everything kept per person besides the session itself. Sign-out removes all
 * of it, so the next person on a shared device starts with nothing of theirs.
 * The chosen city and the cookie choice are about the device, not the person.
 */
const USER_DATA_KEYS = [
  'buybuild_agent_drafts_v1',
  'buybuild_agent_listings_v1',
  'buybuild_owner_listing_draft_v1',
  'buybuild_saved_properties_v1',
  SELLER_DRAFT_KEY,
  // Listings viewed, compared and searches saved in this browser: a house hunt is the person's.
  RECENTLY_VIEWED.key,
  COMPARE.key,
  SAVED_SEARCHES.key,
] as const;

export function getSession(): Session | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Session;
    // Storage is user-writable, so treat it as untrusted input rather than
    // assuming the shape survived intact.
    if (!parsed?.user?.id || !isRole(parsed.role)) {
      return null;
    }
    // Older builds stored the whole profile. Read back only what is kept now;
    // the next setSession or sign-out replaces the old copy.
    const { id, name, phone, isOnboarded } = parsed.user;
    const staffRoles = parseStaffRoles(parsed.staffRoles);
    return staffRoles
      ? { user: { id, name, phone, isOnboarded }, role: parsed.role, staffRoles }
      : { user: { id, name, phone, isOnboarded }, role: parsed.role };
  } catch {
    return null;
  }
}

export function setSession(
  /** The pincode is not kept with the session: it only sets the starting place. */
  user: SessionUser & { pincode?: string | null },
  role: SessionRole = 'buyer',
  staffRoles?: readonly StaffRole[],
): void {
  const cleanStaffRoles = parseStaffRoles(staffRoles);
  const stored: Session = cleanStaffRoles
    ? {
        user: { id: user.id, name: user.name, phone: user.phone, isOnboarded: user.isOnboarded },
        role,
        staffRoles: cleanStaffRoles,
      }
    : {
        user: { id: user.id, name: user.name, phone: user.phone, isOnboarded: user.isOnboarded },
        role,
      };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
  } catch {
    // Storage unavailable (private mode, quota); the session stays in-memory
    // for this page only, which is the safe direction to fail.
  }
  window.dispatchEvent(new Event(SESSION_CHANGED_EVENT));
  void startFromPincode(user.pincode);
}

/**
 * Starts the signed-in person at their own pincode when nobody has chosen a
 * place on this device. Without it someone who had just typed theirs at
 * sign-up was still shown the default city.
 */
export async function startFromPincode(pincode: unknown): Promise<void> {
  const userId = getSession()?.user.id;
  if (!userId || typeof pincode !== 'string' || pincode === '' || hasChosenPlace()) return;
  if (getStoredPlace().pincode === pincode) return;
  try {
    const place = await lookupPincode(pincode);
    // Signed out, or someone else in, while waiting: it is not their place.
    if (getSession()?.user.id === userId) setProfilePlace(place);
  } catch {
    // Offline, or not a pincode we know. The place in the header can still be chosen.
  }
}

/**
 * Ends the session on the server, then locally.
 *
 * clearSession alone only forgets the browser's copy — the session cookie is
 * HttpOnly and the server would still accept it, so "Sign Out" left the user
 * signed in. The local clear happens whatever the request does: a network
 * failure must not leave someone stuck in an account they asked to leave.
 */
export async function signOut(): Promise<void> {
  try {
    await fetch('/v1/auth/logout', { method: 'POST', credentials: 'include' });
  } catch {
    // Offline or the API is down. The server session outlives this, which is
    // why it is also given a finite expiry.
  } finally {
    // A held checkout attempt belongs to the person signing out. Not on an
    // expired session (clearSession alone): signing back in must find the
    // same key, or a retry could place a second order.
    clearCheckoutAttempt();
    clearSession();
  }
}

/** The account /dev-login signs in as on the local dev server. */
export const DEV_DEMO_USER_ID = 'dev-user';

/**
 * Discards the stored session if the server does not recognise it.
 *
 * The browser's copy is a plain localStorage object with no way to know whether
 * the HttpOnly cookie beside it is still valid. When they disagree the app
 * looks signed in and behaves signed out — a header with your name above a page
 * of "Sign in to continue", which is worse than either state on its own. It
 * happens after a session expires, after signing out in another tab, and
 * whenever a stale test session is left behind.
 *
 * The server is the authority: a 401 clears the local copy so the app agrees
 * with reality. Any other failure — offline, API down — leaves it alone, since
 * an unreachable server is not evidence that the session ended.
 */
export async function verifyStoredSession(): Promise<void> {
  const session = getSession();
  if (!session) return;
  // Drops the fields older builds kept (email, GSTIN, address). Same session,
  // so no event: nothing on screen changes.
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Storage unavailable; getSession already reads only the kept fields.
  }
  // The /dev-login demo user is never known to the server, so on the dev
  // server it is kept. A production build has no /dev-login to create it.
  if (import.meta.env.DEV && session.user.id === DEV_DEMO_USER_ID) return;

  try {
    const response = await fetch('/v1/auth/me', { credentials: 'include' });
    const body: unknown = response.ok ? await response.json() : null;
    // Signed out or switched accounts while waiting: the answer is about a
    // session that is gone, and must neither restore it nor end the new one.
    if (JSON.stringify(getSession()) !== JSON.stringify(session)) return;
    if (response.status === 401) clearSession({ keepSellerDraft: true });
    if (response.ok) {
      adoptServerRole(session, body);
      void startFromPincode((body as { pincode?: unknown } | null)?.pincode);
    }
  } catch {
    // Offline. Keep what we have; the next privileged request will fail
    // honestly on its own.
  }
}

/**
 * The role is stored at sign-in, but an admin can change it afterwards (making
 * someone a verifier, or taking that back). The server's answer wins; a role
 * this build does not know, or another account's, changes nothing.
 */
function adoptServerRole(session: Session, body: unknown): void {
  const { id, role, staffRoles } = (body ?? {}) as {
    id?: unknown;
    role?: unknown;
    staffRoles?: unknown;
  };
  if (id !== session.user.id || !isRole(role)) return;
  const nextStaffRoles = parseStaffRoles(staffRoles);
  const prevStaffKey = (session.staffRoles ?? []).join(',');
  const nextStaffKey = (nextStaffRoles ?? []).join(',');
  if (role === session.role && prevStaffKey === nextStaffKey) return;
  const nextSession: Session = nextStaffRoles
    ? { user: session.user, role, staffRoles: nextStaffRoles }
    : { user: session.user, role };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextSession));
  } catch {
    return;
  }
  window.dispatchEvent(new Event(SESSION_CHANGED_EVENT));
}

/**
 * `keepSellerDraft` is for a session that expired: "Save & Continue Later" must
 * still be there after signing in again. The draft names its account, so nobody
 * else is shown it; the other keys do not, and always go.
 */
export function clearSession({ keepSellerDraft = false } = {}): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
    USER_DATA_KEYS.forEach((key) => {
      if (keepSellerDraft && key === SELLER_DRAFT_KEY) return;
      localStorage.removeItem(key);
    });
  } catch {
    // Ignore storage errors — the event below still updates the UI.
  }
  setProfilePlace(null);
  clearCart();
  announceBrowserListsChanged();
  window.dispatchEvent(new Event(SESSION_CHANGED_EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(SESSION_CHANGED_EVENT, onChange);
  // `storage` fires when another tab signs in or out, so all tabs agree.
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(SESSION_CHANGED_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

// Cached so getSnapshot returns a stable reference between changes —
// useSyncExternalStore loops forever if it gets a fresh object each call.
let cachedRaw: string | null = null;
let cachedSession: Session | null = null;

function getSnapshot(): Session | null {
  let raw: string | null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    raw = null;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedSession = getSession();
  }
  return cachedSession;
}

/** Subscribe a component to the current session. */
export function useSession(): Session | null {
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}
