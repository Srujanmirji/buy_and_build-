import { expect, test, type Locator, type Page } from '@playwright/test';

import { choose } from './choices';
import { signInSeeded } from './session';

/**
 * What an owner does with a listing, and what an admin does to one. Two roles,
 * so two sign-ins, each shared by every test here: the API allows 160 sign-in
 * calls per 15 minutes from one network. The listings come from the seed
 * (apps/api/scripts/e2e-database.mjs), one for each thing done to one, except
 * the one that gets deleted, which the test posts. Not safe to retry on its own:
 * a retry meets listings the first attempt already changed.
 */
test.describe.configure({ mode: 'serial' });

const OWNER_DIGITS = '9800000203';
const ADMIN_DIGITS = '9800000904';
const PAUSE = { title: 'Pause test flat in Navanagar' };
const SOLD = { title: 'Sold test flat in Keshwapur' };
const RENEW = { title: 'Renew test flat in Gokul Road' };
const PENDING = { title: 'Pending test flat in Unkal' };
const TAKEDOWN = { title: 'Takedown test flat in Vidyagiri' };
const THROWAWAY_TITLE = 'Delete test flat in Hosur';
const TAKEDOWN_REASON = 'The photos do not show this property.';
/** A 1x1 PNG, small enough to inline and real enough for the API's image check. */
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

let owner: Page;
let admin: Page;

test.beforeAll(async ({ browser }) => {
  owner = await browser.newPage();
  admin = await browser.newPage();
  await signInSeeded(owner, OWNER_DIGITS, 'Journey Owner');
  await signInSeeded(admin, ADMIN_DIGITS, 'Journey Admin');
});

test.afterAll(async () => {
  await owner.close();
  await admin.close();
});

/** The owner's card for one listing; titles in this file never contain one another. */
function card(page: Page, title: string): Locator {
  return page.getByTestId('your-listings').getByRole('listitem').filter({ hasText: title });
}

async function openOwnListings(): Promise<void> {
  await owner.goto('/account/listings');
  await expect(owner.getByRole('heading', { level: 2, name: 'Your listings' })).toBeVisible();
}

async function chooseFromMore(listing: Locator, item: string): Promise<void> {
  await listing.getByRole('button', { name: 'More', exact: true }).click();
  await listing.getByRole('button', { name: item, exact: true }).click();
}

test('an owner pauses a live listing, then resumes it', async () => {
  await openOwnListings();
  const listing = card(owner, PAUSE.title);
  await expect(listing.getByText('Live', { exact: true })).toBeVisible();

  await chooseFromMore(listing, 'Pause');
  await expect(
    listing.getByRole('status').filter({ hasText: 'Paused. It is out of search and its page is hidden until you resume it.' }),
  ).toBeVisible();
  await expect(listing.getByText('Paused', { exact: true })).toBeVisible();

  await chooseFromMore(listing, 'Resume');
  await expect(listing.getByRole('status').filter({ hasText: 'Resumed, and in search again.' })).toBeVisible();
  await expect(listing.getByText('Live', { exact: true })).toBeVisible();
});

test('an owner marks a rental rented, then puts it back on the market', async () => {
  await openOwnListings();
  const listing = card(owner, SOLD.title);

  await chooseFromMore(listing, 'Mark as rented');
  await expect(
    listing.getByRole('status').filter({ hasText: 'Marked rented. It has left search; its page stays up and says so.' }),
  ).toBeVisible();
  await expect(listing.getByText('Sold or rented', { exact: true })).toBeVisible();

  await chooseFromMore(listing, 'Put back on the market');
  await expect(listing.getByRole('status').filter({ hasText: 'Back on the market, and in search again.' })).toBeVisible();
  await expect(listing.getByText('Live', { exact: true })).toBeVisible();
});

test('an owner keeps a listing in its last week live, and the reminder goes', async () => {
  await openOwnListings();
  const listing = card(owner, RENEW.title);
  await expect(listing.getByText(`Is “${RENEW.title}” still available?`)).toBeVisible();

  await listing.getByRole('button', { name: 'Keep it live', exact: true }).click();
  await expect(listing.getByRole('status').filter({ hasText: 'Renewed. Live for another 60 days.' })).toBeVisible();
  await expect(listing.getByRole('button', { name: 'Keep it live', exact: true })).toHaveCount(0);
});

test('on a phone, the More menu and the edit form stay inside the screen', async () => {
  const desktop = owner.viewportSize()!;
  await owner.setViewportSize({ width: 375, height: 800 });
  try {
    await openOwnListings();
    // One whose More button wraps to the left of the card, one where it sits on the right.
    for (const { title } of [PAUSE, PENDING]) {
      const more = card(owner, title).getByRole('button', { name: 'More', exact: true });
      await more.click();
      const menu = await card(owner, title).getByRole('list').filter({ hasText: 'Delete' }).boundingBox();
      expect(menu!.x).toBeGreaterThanOrEqual(0);
      expect(menu!.x + menu!.width).toBeLessThanOrEqual(375);
      await more.click();
    }

    await card(owner, PAUSE.title).getByRole('link', { name: 'Edit details' }).click();
    for (const step of [/What are you listing/, /Where is it/]) {
      await expect(owner.getByRole('heading', { name: step })).toBeVisible();
      expect(await owner.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
      await owner.getByRole('button', { name: 'Continue', exact: true }).click();
    }
  } finally {
    await owner.setViewportSize(desktop);
  }
});

test('an owner posts a throwaway flat and deletes it for good', async () => {
  // Posting takes seven steps.
  test.setTimeout(120_000);
  await owner.goto('/properties/post');
  await choose(owner, owner.getByRole('radio', { name: 'Owner', exact: true }));
  await choose(owner, owner.getByRole('radio', { name: 'Rent it out', exact: true }));
  await choose(owner, owner.getByRole('radio', { name: 'Flat / Apartment', exact: true }));
  await owner.getByRole('button', { name: 'Continue', exact: true }).click();

  await expect(owner.getByRole('heading', { name: /Where is it/ })).toBeVisible();
  const pincode = owner.getByLabel('Pincode', { exact: true });
  await pincode.fill('580020');
  await expect(pincode).toHaveAccessibleDescription(/hubballi/i);
  await owner.getByLabel('Locality', { exact: true }).fill('Hosur');
  await owner.getByRole('button', { name: 'Continue', exact: true }).click();

  await expect(owner.getByRole('heading', { name: /Property profile/ })).toBeVisible();
  await choose(owner, owner.getByRole('radio', { name: '2 BHK', exact: true }));
  await owner.getByLabel('Built-up area', { exact: true }).fill('1050');
  await owner.getByRole('button', { name: 'Continue', exact: true }).click();

  await expect(owner.getByRole('heading', { name: /Price and terms/ })).toBeVisible();
  await owner.getByLabel('Monthly rent', { exact: true }).fill('15000');
  await owner.getByRole('button', { name: 'Continue', exact: true }).click();

  await expect(owner.getByRole('heading', { name: /Photos and a title/ })).toBeVisible();
  await owner.getByLabel(/^Photos/).setInputFiles({ name: 'front.png', mimeType: 'image/png', buffer: TINY_PNG });
  await expect(owner.getByRole('list', { name: 'Photos you picked' }).getByText('Uploaded', { exact: true })).toBeVisible();
  await owner.getByLabel('Listing title', { exact: true }).fill(THROWAWAY_TITLE);
  await owner.getByRole('button', { name: 'Continue', exact: true }).click();

  await expect(owner.getByRole('heading', { name: /Amenities and rules/ })).toBeVisible();
  await owner.getByText('I own this property.', { exact: true }).click();
  await expect(owner.getByLabel('I own this property.', { exact: true })).toBeChecked();
  await owner.getByRole('button', { name: 'Continue', exact: true }).click();

  await expect(owner.getByRole('heading', { name: /Review and post/ })).toBeVisible();
  await owner.getByRole('button', { name: 'Post listing', exact: true }).click();
  await expect(owner.getByRole('heading', { name: 'Your listing is live' })).toBeVisible();

  await openOwnListings();
  const listing = card(owner, THROWAWAY_TITLE);
  await expect(listing).toBeVisible();

  await chooseFromMore(listing, 'Delete');
  const confirm = listing.getByRole('alertdialog');
  await expect(confirm.getByText(`Delete “${THROWAWAY_TITLE}” permanently?`)).toBeVisible();
  await confirm.getByRole('button', { name: 'Delete permanently', exact: true }).click();
  await expect(card(owner, THROWAWAY_TITLE)).toHaveCount(0);

  // Gone from the account, not just from this page.
  await owner.reload();
  await expect(owner.getByRole('heading', { level: 2, name: 'Your listings' })).toBeVisible();
  await expect(card(owner, THROWAWAY_TITLE)).toHaveCount(0);
});

test('an owner sees a listing waiting for approval before the admin acts', async () => {
  await openOwnListings();
  await expect(card(owner, PENDING.title).getByText('Waiting for approval', { exact: true })).toBeVisible();
  await expect(card(owner, TAKEDOWN.title).getByText('Live', { exact: true })).toBeVisible();
});

test('an admin approves the waiting listing', async () => {
  await admin.goto('/admin?tab=moderation');
  const waiting = admin.getByRole('listitem').filter({ hasText: PENDING.title });
  await expect(waiting).toBeVisible();

  await waiting.getByRole('button', { name: 'Approve & pay', exact: true }).click();
  await expect(admin.getByRole('status').filter({ hasText: 'Approved and now live.' })).toBeVisible();
  await expect(waiting).toHaveCount(0);
});

test('an admin takes a live listing down with a reason', async () => {
  await admin.goto('/admin?tab=moderation');
  const live = admin.getByRole('listitem').filter({ hasText: TAKEDOWN.title });
  await expect(live).toBeVisible();

  await live.getByRole('button', { name: 'Take down', exact: true }).click();
  const dialog = admin.getByRole('dialog');
  await expect(dialog.getByText('Take this listing down')).toBeVisible();
  // Without a reason the dialog refuses, out loud.
  await dialog.getByRole('button', { name: 'Take down', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('Write at least 3 characters');

  await dialog.getByLabel('Reason the poster will see').fill(TAKEDOWN_REASON);
  await dialog.getByRole('button', { name: 'Take down', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(live).toHaveCount(0);
});

test('the owner sees both decisions in the account, with the reason', async () => {
  await openOwnListings();
  await expect(card(owner, PENDING.title).getByText('Live', { exact: true })).toBeVisible();

  const down = card(owner, TAKEDOWN.title);
  await expect(down.getByText('Taken down', { exact: true })).toBeVisible();
  await expect(down.getByRole('note')).toContainText('Why it was taken down');
  await expect(down.getByRole('note')).toContainText(TAKEDOWN_REASON);
});
