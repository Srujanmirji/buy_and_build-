import { describe, test, expect } from 'vitest';
import { describeApplication } from '../features/seller/applicationState';

describe("What an applicant is told about their own application", () => {
  test.each([
    'submitted',
    'identity_review',
    'professional_review',
    'more_info_required',
    'approved',
    'rejected',
    'temporarily_suspended',
    'reverification_required',
  ])('%s says something', (status) => {
    // Every status the server can send. The screen used to switch on words it
    // never sends, so an approved applicant saw no icon, no heading and no
    // explanation — every branch was false and the card rendered empty.
    const state = describeApplication(status);

    expect(state.title).not.toBe('');
    expect(state.body).not.toBe('');
    expect(state.icon).not.toBe('');
  });

  test('approval says what it grants, in the applicant\'s terms', () => {
    expect(describeApplication('approved').title).toMatch(/approved to sell/i);
    expect(describeApplication('approved').isDecided).toBe(true);
  });

  test('a status this build has never heard of is not a blank screen', () => {
    // A newer server is a reason to be cautious, not to tell somebody nothing
    // about an application they have already sent.
    const state = describeApplication('some_future_status');

    expect(state.title).toMatch(/under review/i);
    expect(state.isDecided).toBe(false);
  });

  test('only a decision is a decision', () => {
    expect(describeApplication('identity_review').isDecided).toBe(false);
    expect(describeApplication('more_info_required').isDecided).toBe(false);
    expect(describeApplication('rejected').isDecided).toBe(true);
  });
});
