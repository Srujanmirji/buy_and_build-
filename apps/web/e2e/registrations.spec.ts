import { expect, test, type Page } from '@playwright/test';

import { listBusiness } from './business';
import { signIn, signInSeeded } from './session';

/**
 * The four journeys no other browser test walks, each against the real API: a
 * tradesperson's listing, a seller's application, an agent's application and an
 * account deletion. Every account is made through the pages, and every upload
 * goes through the web server's /v1 proxy, which is where a mismatch between
 * the two sides would show.
 */

/** Seeded by apps/api/scripts/e2e-database.mjs; also used by owner-admin-journeys.spec.ts. */
const ADMIN_DIGITS = '9800000904';
/** A 1x1 PNG: real enough for the API's file check, and compared byte for byte. */
const SCAN = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const scanFile = (name: string) => ({ name, mimeType: 'image/png', buffer: SCAN });

/** A number of this run's own: a retry meets an account the first attempt made. */
const digits = (who: number) => `98000007${who}${test.info().retry}`;

/** Opens a document link the way the browser would, with this page's session. */
async function expectTheScan(page: Page, href: string | null): Promise<void> {
  expect(href).toMatch(/^\/v1\//);
  const file = await page.request.get(href!);
  expect(file.status()).toBe(200);
  expect(await file.body()).toEqual(SCAN);
}

test('a tradesperson lists a business, an admin verifies it, and a visitor sends an enquiry', async ({
  browser,
  page: owner,
}) => {
  test.setTimeout(120_000);
  const name = `Basavaraj Plumbing Works ${test.info().retry}`;
  await signIn(owner, digits(1), 'Basavaraj Plumber');
  const listingPath = await listBusiness(owner, name);

  // The owner sends the two files the Verified badge needs.
  await owner.goto('/account/business');
  const checks = owner.getByRole('region', { name: 'Get verified' });
  const sent = [
    { check: 'PAN card', reference: 'ABCDE1234F' },
    { check: 'Trade licence', reference: 'TL-580020-7' },
  ];
  for (const { check, reference } of sent) {
    const row = checks.getByRole('listitem', { name: check });
    await row.getByRole('textbox').fill(reference);
    await row.locator('input[type="file"]').setInputFiles(scanFile('check.png'));
    await row.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(row.getByRole('status')).toHaveText('Sent. Our team will check it.');
  }

  // Sent is not approved: the public page carries no badge yet.
  const visitorContext = await browser.newContext();
  const visitor = await visitorContext.newPage();
  await visitor.goto(listingPath);
  await expect(visitor.getByRole('heading', { level: 1, name })).toBeVisible();
  await expect(visitor.getByText('Verified', { exact: true })).toHaveCount(0);

  const adminContext = await browser.newContext();
  const admin = await adminContext.newPage();
  await signInSeeded(admin, ADMIN_DIGITS, 'Journey Admin');
  await admin.goto('/verify');
  await admin.getByRole('button', { name: `Show evidence from ${name}` }).click();
  const evidence = admin.getByRole('region', { name: `Evidence from ${name}` });
  await expectTheScan(admin, await evidence.getByRole('link').first().getAttribute('href'));
  // Each approval takes its own button away, so the first one left is the next check.
  const approve = evidence.getByRole('button', { name: 'Approve', exact: true });
  await expect(approve).toHaveCount(2);
  await approve.first().click();
  await expect(approve).toHaveCount(1);
  await approve.first().click();
  await expect(approve).toHaveCount(0);
  await adminContext.close();

  await signIn(visitor, digits(2), 'Meena Visitor');
  await visitor.goto(listingPath);
  await expect(visitor.getByRole('heading', { level: 1, name })).toBeVisible();
  await expect(visitor.getByText('Verified', { exact: true }).first()).toBeVisible();
  await visitor.getByRole('button', { name: 'I’m interested' }).first().click();
  const dialog = visitor.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Yes, I’m interested' }).click();
  await expect(dialog.getByRole('heading', { name: 'Interest sent!' })).toBeVisible();
  await visitorContext.close();

  // The enquiry reaches the owner.
  await owner.reload();
  await expect(
    owner.getByRole('region', { name: 'Latest interest' }).getByRole('listitem'),
  ).toHaveCount(1);
});

test('a seller applies with a document, and an admin opens the document', async ({
  browser,
  page,
}) => {
  test.setTimeout(120_000);
  const business = `Unkal Hardware Mart ${test.info().retry}`;
  await signIn(page, digits(3), 'Iranna Seller');

  await page.goto('/seller?view=wizard&step=selling-type');
  const materials = page.getByRole('checkbox', { name: 'Select Construction Materials' });
  await materials.click();
  await expect(materials).toBeChecked();
  await page.getByRole('button', { name: 'Continue →' }).click();

  await page.getByLabel(/Full Name/).fill('Iranna Seller');
  await page.getByLabel(/Date of Birth/).fill('1990-04-12');
  await page.getByLabel(/Aadhaar Number/).fill('234567890123');
  await page.getByLabel(/PAN Number/).fill('ABCDE1234F');
  await page.getByLabel(/Residential Address/).fill('12 Station Road, Hubballi 580020');
  await page.getByLabel('PAN card copy').setInputFiles(scanFile('seller-pan.png'));
  await expect(page.getByText(/seller-pan\.png · /)).toBeVisible();
  await page.getByRole('button', { name: 'Continue →' }).click();

  await page.getByLabel(/Business Name/).fill(business);
  await page.getByLabel(/Business Type/).selectOption('Sole Proprietorship');
  await page.getByLabel(/Registered Address/).fill('12 Station Road, Hubballi 580020');
  await page.getByRole('button', { name: 'Save & Continue →' }).click();

  await page.getByLabel('Pincode', { exact: true }).fill('580020');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: 'Save & Continue →' }).click();

  // One product from the catalogue, priced later.
  await page.getByLabel('Search products').fill('OPC 53');
  await page.getByRole('checkbox', { name: /OPC 53 Grade Cement/ }).check();
  await page.getByRole('button', { name: 'Continue with 1 product' }).click();
  await page.getByRole('button', { name: "I'll add prices later" }).click();

  // Bank details are asked only while ordering is on (LAUNCH_CONFIG turns it off).
  if (process.env.LAUNCH_CONFIG !== '1') {
    await page.getByLabel(/Account Holder Name/).fill('Iranna Seller');
    await page.getByLabel(/Bank Name/).fill('State Bank of India');
    await page.getByLabel(/IFSC/).fill('SBIN0000123');
    await page.getByLabel(/Account Number/).fill('12345678901');
    await page.getByRole('button', { name: 'Continue to Review →' }).click();
  }

  // The two declarations, then the confirmation.
  await page.getByRole('checkbox', { name: /I confirm that all provided information/ }).check();
  await page.getByRole('checkbox', { name: /I agree to the/ }).check();
  await page.getByRole('button', { name: 'Submit for Review →' }).click();
  await page.getByRole('button', { name: 'Yes, Submit Now' }).click();
  await expect(page).toHaveURL(/step=status/);
  await expect(page.getByText(/BNB-SELLER-/).first()).toBeVisible();

  const adminContext = await browser.newContext();
  const admin = await adminContext.newPage();
  await signInSeeded(admin, ADMIN_DIGITS, 'Journey Admin');
  await admin.goto('/admin?tab=kyc');
  const application = admin.getByRole('listitem').filter({ hasText: business }).first();
  await expectTheScan(
    admin,
    await application.getByRole('link', { name: /PAN/ }).getAttribute('href'),
  );
  await adminContext.close();
});

test('an agent sends an application', async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page, digits(4), 'Kavita Agent');

  await page.goto('/agent/onboarding');
  await page.getByRole('button', { name: 'Continue to your details →' }).click();

  await page.getByLabel('Full name (as on PAN)').fill('Kavita Agent');
  await page.getByLabel('City you work in').fill('Hubballi');
  await page.getByRole('button', { name: 'Continue to identity →' }).click();

  await page.getByLabel('Aadhaar number').fill('234567890123');
  await page.getByLabel('PAN', { exact: true }).fill('ABCDE1234F');
  await page.getByLabel('PAN card', { exact: true }).setInputFiles(scanFile('agent-pan.png'));
  await expect(page.getByText(/agent-pan\.png · /)).toBeVisible();
  await page.getByRole('button', { name: 'Review application →' }).click();

  await page
    .getByLabel('The details and documents I have given are mine and are accurate.')
    .check();
  await page.getByLabel(/I accept the/).check();
  await page.getByRole('button', { name: 'Submit for verification' }).click();
  await expect(page).toHaveURL(/\/agent\/application-submitted/);

  // Kept by the server, not only by this page.
  await page.goto('/agent/onboarding');
  await expect(page).toHaveURL(/\/agent\/application-status/);
});

test('a person deletes the account, and their public page is gone', async ({ browser, page }) => {
  test.setTimeout(90_000);
  const name = `Leaving Soon Painters ${test.info().retry}`;
  await signIn(page, digits(5), 'Leaving Person');
  const listingPath = await listBusiness(page, name);

  const strangerContext = await browser.newContext();
  const stranger = await strangerContext.newPage();
  await stranger.goto(listingPath);
  await expect(stranger.getByRole('heading', { level: 1, name })).toBeVisible();

  await page.goto('/account/profile');
  await page.getByRole('button', { name: 'Delete account…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete your account?' });
  await dialog.getByRole('button', { name: /^Text a code to \+91/ }).click();
  await dialog.getByLabel('Digit 1').pressSequentially('123456');
  await expect(page).toHaveURL(/\/delete-account\?deleted=1/);
  await expect(page.getByText('Your account has been deleted')).toBeVisible();

  const gone = await stranger.goto(listingPath);
  expect(gone?.status()).toBe(404);
  await expect(stranger.getByRole('heading', { name: 'This page does not exist' })).toBeVisible();
  await expect(stranger.getByText(name)).toHaveCount(0);
  await strangerContext.close();
});
