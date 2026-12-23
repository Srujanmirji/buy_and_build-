import assert from 'node:assert/strict';
import { test } from 'node:test';
import { zSessionResponse, zSessionUser, zUserProfile } from '@buybuild/contracts/schemas';

/** What GET /v1/auth/me answers for an account with every column that may be empty left empty. */
const EMPTY_ACCOUNT = {
  id: '3f0f5a3e-5b1c-4b7e-9f0a-6d1f2c3b4a5d',
  phone: '+919800000001',
  fullName: null,
  email: null,
  role: 'buyer',
  buyerRole: null,
  city: null,
  pincode: null,
  addressLine: null,
  gstin: null,
  deliverySpeed: 'standard',
  interestedCategories: [],
  whatsappNotifications: true,
  isOnboarded: true,
  staffRoles: [],
  blockedAt: null,
  blockedReason: null,
};

test('a restart accepts the account however little it has filled in', () => {
  const read = zSessionUser.safeParse(EMPTY_ACCOUNT);
  assert.deepEqual(read.error?.issues ?? [], []);
  assert.deepEqual(zUserProfile.safeParse(EMPTY_ACCOUNT).error?.issues ?? [], []);
});

test('signing in and finishing onboarding accept the same empty answers', () => {
  const { id, phone, fullName, role, buyerRole, pincode, isOnboarded, staffRoles, blockedAt, blockedReason } = EMPTY_ACCOUNT;
  const user = { id, phone, fullName, role, buyerRole, pincode, isOnboarded, staffRoles, blockedAt, blockedReason };
  assert.deepEqual(zSessionResponse.safeParse({ user, onboardingRequired: false }).error?.issues ?? [], []);
});
