import { describe, expect, it } from 'vitest';
import type { Listing } from '@buybuild/contracts/types';
import { accountActions } from '../account-actions';

const LISTING = {
  id: 'l1',
  listingCode: 'PROP-1',
  title: '2 BHK in Vidyanagar',
  status: 'published',
  isVerified: true,
} as Listing;

describe('what needs the owner’s attention', () => {
  it('is nothing for a verified live listing and a finished profile', () => {
    expect(accountActions([LISTING], true)).toEqual([]);
  });

  it('puts a taken-down listing first, with the reviewer’s reason', () => {
    const actions = accountActions(
      [
        { ...LISTING, id: 'a', isVerified: false },
        { ...LISTING, id: 'b', title: 'Shop', status: 'rejected', reviewerFeedback: 'Photos are of another property.' },
      ],
      true,
    );

    expect(actions[0]).toMatchObject({
      text: '“Shop” was taken down: Photos are of another property.',
      isUrgent: true,
    });
    expect(actions[1]?.text).toMatch(/Verified badge/);
  });

  it('asks for the profile before any badge', () => {
    const actions = accountActions([{ ...LISTING, isVerified: false }], false);

    expect(actions.map((action) => action.key)).toEqual(['profile', 'verify-l1']);
  });

  it('never asks about listings that are sold or archived', () => {
    expect(
      accountActions(
        [
          { ...LISTING, status: 'unavailable', isVerified: false },
          { ...LISTING, status: 'archived', isVerified: false },
        ],
        true,
      ),
    ).toEqual([]);
  });

  it('stops at four', () => {
    const many = Array.from({ length: 6 }, (_, n) => ({ ...LISTING, id: `l${n}`, isVerified: false }));
    expect(accountActions(many, true)).toHaveLength(4);
  });

  it('says a listing hidden for a check is our team’s, and one the owner paused is theirs to resume', () => {
    const actions = accountActions(
      [
        { ...LISTING, id: 'p', title: 'Shop', status: 'paused' },
        { ...LISTING, id: 'h', title: 'Flat', status: 'under_review' },
      ],
      true,
    );

    expect(actions).toEqual([
      expect.objectContaining({ text: '“Flat” is hidden while our team checks a report about it.', isUrgent: true }),
      expect.objectContaining({
        text: '“Shop” is paused. Buyers cannot find it until you resume it.',
        to: '/account/listings?status=paused',
        isUrgent: false,
      }),
    ]);
  });

  it('says an expired listing is out of search, urgently, linking to the expired ones', () => {
    const actions = accountActions([{ ...LISTING, status: 'expired', expiresAt: null }], true);

    expect(actions).toEqual([
      {
        key: 'expired-l1',
        text: '“2 BHK in Vidyanagar” expired and is out of search. Renew it to bring it back.',
        to: '/account/listings?status=expired',
        isUrgent: true,
      },
    ]);
  });

  it('asks about a listing with three days left after paused ones, and not with thirty', () => {
    const DAY = 86_400_000;
    const actions = accountActions(
      [
        { ...LISTING, id: 'soon', expiresAt: new Date(Date.now() + 3 * DAY).toISOString() },
        { ...LISTING, id: 'later', expiresAt: new Date(Date.now() + 30 * DAY).toISOString() },
        { ...LISTING, id: 'p', title: 'Shop', status: 'paused', expiresAt: null },
      ],
      true,
    );

    expect(actions.map((action) => action.key)).toEqual(['paused-p', 'renew-soon']);
    expect(actions[1]).toEqual({
      key: 'renew-soon',
      text: 'Is “2 BHK in Vidyanagar” still available?',
      to: '/account/listings',
      isUrgent: false,
    });
  });
});
