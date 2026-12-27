import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { OwnProvider } from '@buybuild/contracts/types';
import {
  businessActions,
  businessPageLabel,
  businessPages,
  businessStatus,
  canEditBusiness,
  canOpenProfile,
  chooseBusinessAction,
  parseMyBusinesses,
  type AlertButton,
  businessViewer,
} from './myBusinesses.ts';

const business = (over: Partial<OwnProvider> = {}): OwnProvider => ({
  id: '11111111-1111-4111-8111-111111111111',
  listingCode: 'SRV-2026-000001',
  businessName: 'Hubli Plumbing Works',
  category: 'plumbers',
  about: '',
  locality: 'Vidyanagar',
  city: 'Hubballi',
  pincode: null,
  experienceYears: 4,
  projectsCompleted: 12,
  ratingCount: 0,
  averageRating: null,
  isVerified: false,
  publishedAt: '2026-11-01T00:00:00Z',
  status: 'published',
  reviewerFeedback: null,
  ...over,
});

test('a team-paused business keeps its status and reason through parsing', () => {
  const [parsed] = parseMyBusinesses([
    business({ status: 'paused', reviewerFeedback: 'Your photos show another firm’s name.' }),
  ]);
  assert.equal(parsed!.status, 'paused');
  assert.equal(parsed!.reviewerFeedback, 'Your photos show another firm’s name.');
});

test('a response that is not a list, or a row without its status, is refused with a readable message', () => {
  const unreadable = { message: 'The server returned an unexpected response.' };
  assert.throws(() => parseMyBusinesses({ items: [] }), unreadable);
  const { status: _status, ...withoutStatus } = business();
  assert.throws(() => parseMyBusinesses([withoutStatus]), unreadable);
});

test('a business our team paused is never "Live", even though it was published once', () => {
  const status = businessStatus(
    business({ status: 'paused', reviewerFeedback: 'Fix the photos.' }),
  );
  assert.equal(status.label, 'Paused by our team');
  assert.match(status.note, /Fix the photos\./);
  assert.notEqual(status.tone, 'success');
});

test('a team-paused owner is told to fix it and send it for review, not to wait', () => {
  for (const reviewerFeedback of ['Fix the photos.', null]) {
    const { note } = businessStatus(business({ status: 'paused', reviewerFeedback }));
    assert.match(note, /Fix it, then send it for review\./, String(reviewerFeedback));
    assert.doesNotMatch(note, /website/);
  }
});

test('only a business our team paused can be sent for review, and never an unlisted one', () => {
  assert.equal(businessPages('paused')[0], 'review');
  assert.deepEqual(businessPages('archived'), []);
  assert.deepEqual(businessPages('published'), ['interest', 'verification', 'work']);
  for (const status of ['published', 'unavailable', 'pending_review', 'archived', 'draft'] as const)
    assert.equal(businessPages(status).includes('review'), false, status);
});

test('every owner status has its own label, and anything else is "Not live"', () => {
  const labels = Object.fromEntries(
    (
      [
        'published',
        'unavailable',
        'paused',
        'pending_review',
        'archived',
        'draft',
        'expired',
      ] as const
    ).map((status) => [status, businessStatus(business({ status })).label]),
  );
  assert.deepEqual(labels, {
    published: 'Live',
    unavailable: 'Paused by you',
    paused: 'Paused by our team',
    pending_review: 'Under review',
    archived: 'Unlisted',
    draft: 'Not live',
    expired: 'Not live',
  });
});

test('only a live business opens its public page', () => {
  assert.equal(canOpenProfile('published'), true);
  for (const status of ['unavailable', 'paused', 'pending_review', 'archived'] as const)
    assert.equal(canOpenProfile(status), false, status);
});

test('an edit is offered only where the API accepts one', () => {
  for (const status of ['published', 'unavailable', 'paused', 'pending_review'] as const)
    assert.equal(canEditBusiness(status), true, status);
  for (const status of ['draft', 'archived', 'rejected', 'expired'] as const)
    assert.equal(canEditBusiness(status), false, status);
});

test('the menu offers only what the API accepts from each status', () => {
  assert.deepEqual(businessActions('published'), ['pause', 'unlist']);
  assert.deepEqual(businessActions('unavailable'), ['resume', 'unlist']);
  // The API refuses to unlist a business our team paused or is reviewing.
  assert.deepEqual(businessActions('paused'), []);
  assert.deepEqual(businessActions('pending_review'), []);
  assert.deepEqual(businessActions('archived'), []);
});

/** A stand-in for Alert.alert that records each alert, so a test can press its buttons. */
function fakeAlerts() {
  const shown: { title: string; message?: string; buttons?: AlertButton[] }[] = [];
  const spoken: string[] = [];
  const announce = (message: string) => {
    spoken.push(message);
  };
  const alert = (title: string, message?: string, buttons?: AlertButton[]) => {
    shown.push({ title, message, buttons });
  };
  const press = (label: string) =>
    shown
      .at(-1)!
      .buttons!.find((button) => button.text === label)!
      .onPress?.();
  return { shown, spoken, alert, announce, press };
}

test('unlisting asks first, and Cancel leaves the business alone', async () => {
  const alerts = fakeAlerts();
  const calls: string[] = [];
  const change = async (action: string) => {
    calls.push(action);
  };
  chooseBusinessAction('unlist', business(), {
    alert: alerts.alert,
    announce: alerts.announce,
    change,
  });

  assert.equal(calls.length, 0);
  assert.equal(alerts.shown[0]!.title, 'Unlist Hubli Plumbing Works?');
  assert.deepEqual(
    alerts.shown[0]!.buttons!.map((button) => [button.text, button.style]),
    [
      ['Cancel', 'cancel'],
      // HIG Alerts: the owner chose Unlist on purpose, so it isn't drawn as destructive.
      ['Unlist', 'default'],
    ],
  );
  alerts.press('Cancel');
  assert.equal(calls.length, 0);

  chooseBusinessAction('unlist', business(), {
    alert: alerts.alert,
    announce: alerts.announce,
    change,
  });
  alerts.press('Unlist');
  await Promise.resolve();
  assert.deepEqual(calls, ['unlist']);
});

test('pause and resume can be undone, so they go straight through', () => {
  const alerts = fakeAlerts();
  const calls: string[] = [];
  const change = async (action: string) => {
    calls.push(action);
  };
  chooseBusinessAction('pause', business(), {
    alert: alerts.alert,
    announce: alerts.announce,
    change,
  });
  chooseBusinessAction('resume', business({ status: 'unavailable' }), {
    alert: alerts.alert,
    announce: alerts.announce,
    change,
  });
  assert.deepEqual(calls, ['pause', 'resume']);
  assert.equal(alerts.shown.length, 0);
});

test('a refused change shows the server’s reason', async () => {
  const alerts = fakeAlerts();
  const change = async () => {
    throw new Error('Our team paused this business, so it can’t be unlisted.');
  };
  chooseBusinessAction('unlist', business(), {
    alert: alerts.alert,
    announce: alerts.announce,
    change,
  });
  alerts.press('Unlist');
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(alerts.shown.at(-1)!.title, 'That didn’t work');
  assert.equal(
    alerts.shown.at(-1)!.message,
    'Our team paused this business, so it can’t be unlisted.',
  );
});

test('a change that worked is said out loud, so a screen reader hears it', async () => {
  const alerts = fakeAlerts();
  const change = async () => {};
  chooseBusinessAction('pause', business(), {
    alert: alerts.alert,
    announce: alerts.announce,
    change,
  });
  chooseBusinessAction('unlist', business(), {
    alert: alerts.alert,
    announce: alerts.announce,
    change,
  });
  alerts.press('Unlist');
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(alerts.spoken, [
    'Paused. It’s hidden from search until you resume it.',
    'Unlisted. Its quotes were withdrawn, unfinished bookings cancelled, and each customer told.',
  ]);
});

test('a business page is the owner’s when the code is in their own list', () => {
  const look = { isSignedIn: true, isStuck: false, listingCode: 'SRV-1' };
  assert.equal(businessViewer({ ...look, mine: [{ listingCode: 'SRV-1' }] }), 'owner');
  assert.equal(businessViewer({ ...look, mine: [{ listingCode: 'SRV-2' }] }), 'customer');
  assert.equal(businessViewer({ ...look, mine: [] }), 'customer');
});

test('until the own list arrives nobody is offered the number; a guest or a failed check is a customer', () => {
  const look = { isSignedIn: true, isStuck: false, listingCode: 'SRV-1', mine: undefined };
  assert.equal(businessViewer(look), 'unknown');
  assert.equal(businessViewer({ ...look, isStuck: true }), 'customer');
  assert.equal(businessViewer({ ...look, isSignedIn: false }), 'customer');
});

test('a verified business is not told to get verified', () => {
  assert.equal(businessPageLabel('verification', false), 'Get your papers checked');
  assert.equal(businessPageLabel('verification', true), 'Papers checked');
  assert.equal(businessPageLabel('work', true), 'Photos of your work');
});
