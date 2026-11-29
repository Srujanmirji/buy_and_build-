import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { zCompleteOnboardingRequest } from '@buybuild/contracts/schemas';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { IdentityRepository } from './identity.repository.js';
import { closeAfterEach } from '../../platform/database/test-databases.js';

/**
 * The basic details asked after the first sign-in — name, email, address —
 * against real migrations. No goal, no categories.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');

const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const { rows } = await pg.query<{ id: string }>(
    `insert into identity.users (phone) values ('+919800000091') returning id`,
  );
  return { repository: new IdentityRepository(db as never), userId: rows[0]!.id };
}

test('name, pincode and city are enough; the goal and categories are not asked', () => {
  const parsed = zCompleteOnboardingRequest.safeParse({
    fullName: 'Ravi Kumar',
    city: 'Dharwad',
    pincode: '580029',
  });

  assert.equal(parsed.success, true);
});

test('the basic details are saved, with the address, and nothing invented', async () => {
  const { repository, userId } = await setup();
  const input = zCompleteOnboardingRequest.parse({
    fullName: 'Ravi Kumar',
    email: 'Ravi@Example.com',
    city: 'Dharwad',
    pincode: '580029',
    addressLine: '  12, 3rd Cross, Vidyanagar ',
  });

  const user = await repository.completeOnboarding(userId, input);
  const profile = await repository.findProfile(userId);

  assert.equal(user.isOnboarded, true);
  assert.equal(profile?.addressLine, '12, 3rd Cross, Vidyanagar');
  assert.equal(profile?.email, 'ravi@example.com');
  assert.equal(profile?.buyerRole, null, 'nobody was asked, so nobody is a "home builder"');
});

test('the address can be added or corrected later from the profile', async () => {
  const { repository, userId } = await setup();

  const profile = await repository.updateProfile(userId, { addressLine: 'Plot 4, Gokul Road' });

  assert.equal(profile?.addressLine, 'Plot 4, Gokul Road');
});
