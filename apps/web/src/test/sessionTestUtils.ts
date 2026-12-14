import { setSession } from '../shared/stores/session.store';
import type { UserProfile } from '../shared/types/auth';

const BASE_USER: UserProfile = {
  id: 'user-test-1',
  name: 'Test User',
  phone: '9876543210',
  email: 'test@example.com',
  role: 'home_builder',
  city: 'Hyderabad',
  pincode: '500032',
  deliverySpeed: 'standard',
  interestedCategories: [],
  whatsappNotifications: false,
  isOnboarded: true,
  createdAt: '2026-01-01T00:00:00.000Z',
};

/** Seed a signed-in buyer so RequireAuth-guarded routes render. */
export function signInAsBuyer(overrides: Partial<UserProfile> = {}): UserProfile {
  const user = { ...BASE_USER, ...overrides };
  setSession(user, 'buyer');
  return user;
}

/** Seed a signed-in operations user so the /admin route renders. */
export function signInAsAdmin(overrides: Partial<UserProfile> = {}): UserProfile {
  const user = { ...BASE_USER, id: 'user-admin-1', name: 'Ops Admin', ...overrides };
  setSession(user, 'admin');
  return user;
}

/** Seed a signed-in member of the verification team. */
export function signInAsVerifier(): UserProfile {
  const user = { ...BASE_USER, id: 'user-verifier-1', name: 'Checker' };
  setSession(user, 'verifier');
  return user;
}
