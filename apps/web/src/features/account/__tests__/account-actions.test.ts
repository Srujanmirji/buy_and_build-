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
});
