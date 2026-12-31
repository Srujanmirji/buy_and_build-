import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('../../../shared/api/provider-checks.api', async (original) => ({
  ...(await original<typeof import('../../../shared/api/provider-checks.api')>()),
  checksForReview: vi.fn(),
  decideCheck: vi.fn(),
  revealIdentityReference: vi.fn(),
}));

import type {
  ProviderVerificationCheck,
  ProviderVerificationChecks,
} from '@buybuild/contracts/types';
import { ApiError } from '../../../shared/api/problem';
import {
  checksForReview,
  decideCheck,
  revealIdentityReference,
} from '../../../shared/api/provider-checks.api';
import { ProviderEvidencePanel } from '../components/ProviderEvidencePanel';

const ID = '9b2f1c4e-0000-4000-8000-0000000000e1';
const PAN: ProviderVerificationCheck = {
  kind: 'identity',
  // The server sends a PAN masked; the whole one only on purpose.
  reference: '••••••234F',
  fileName: 'pan-card.pdf',
  status: 'pending',
  reviewerNote: null,
  uploadedAt: '2026-12-10T10:00:00.123Z',
  reviewedAt: null,
};
const summary = (
  checks: ProviderVerificationCheck[],
  isVerified = false,
): ProviderVerificationChecks => ({
  kinds: ['identity', 'gstin', 'trade_licence'],
  checks,
  isVerified,
});

const renderPanel = () =>
  render(
    <ProviderEvidencePanel
      providerId={ID}
      businessName="Hubli Plumbing Works"
      setProviders={vi.fn()}
    />,
  );
const panel = () => screen.getByRole('region', { name: 'Evidence from Hubli Plumbing Works' });
const row = (name: string) => within(panel()).findByRole('listitem', { name });

describe('our team’s evidence panel', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(cleanup);

  test('shows the whole PAN only when asked, and hides it again', async () => {
    const user = userEvent.setup();
    vi.mocked(checksForReview).mockResolvedValue(summary([PAN]));
    vi.mocked(revealIdentityReference).mockResolvedValue('ABCDE1234F');
    renderPanel();

    const pan = await row('PAN card');
    expect(revealIdentityReference).not.toHaveBeenCalled();
    await user.click(within(pan).getByRole('button', { name: 'Show full PAN' }));
    expect(await within(pan).findByText('ABCDE1234F')).toBeInTheDocument();
    expect(revealIdentityReference).toHaveBeenCalledWith(ID);

    await user.click(within(pan).getByRole('button', { name: 'Hide PAN' }));
    expect(pan).not.toHaveTextContent('ABCDE1234F');
  });

  test('a revealed PAN goes when the owner sends a new file', async () => {
    const user = userEvent.setup();
    vi.mocked(checksForReview)
      .mockResolvedValueOnce(summary([PAN]))
      .mockResolvedValue(summary([{ ...PAN, uploadedAt: '2026-12-12T09:00:00.000Z' }]));
    vi.mocked(revealIdentityReference).mockResolvedValue('ABCDE1234F');
    vi.mocked(decideCheck).mockRejectedValue(new ApiError(409, 'The owner sent a new file.'));
    renderPanel();

    const pan = await row('PAN card');
    await user.click(within(pan).getByRole('button', { name: 'Show full PAN' }));
    expect(await within(pan).findByText('ABCDE1234F')).toBeInTheDocument();
    // Deciding finds the file changed, and the panel reloads with the new one.
    await user.click(within(pan).getByRole('button', { name: /Approve/ }));
    expect(await within(await row('PAN card')).findByText('••••••234F')).toBeInTheDocument();
    expect(within(await row('PAN card')).queryByText('ABCDE1234F')).toBeNull();
  });

  test('shows each check with its number and the file only our team opens', async () => {
    vi.mocked(checksForReview).mockResolvedValue(summary([PAN]));
    renderPanel();

    const pan = await row('PAN card');
    expect(pan).toHaveTextContent('••••••234F');
    expect(pan).not.toHaveTextContent('ABCDE1234F');
    expect(pan).toHaveTextContent('With our team');
    expect(within(pan).getByRole('link', { name: /pan-card\.pdf/ })).toHaveAttribute(
      'href',
      `/v1/services/admin/providers/${ID}/checks/identity/file`,
    );
    const gstin = await row('GSTIN');
    expect(gstin).toHaveTextContent('Not sent');
    expect(within(gstin).queryByRole('button')).toBeNull();
    expect(panel()).toHaveTextContent('Badge off');
    expect(checksForReview).toHaveBeenCalledWith(ID);
  });

  test('an approved check can be withdrawn with a reason, not approved twice', async () => {
    vi.mocked(checksForReview).mockResolvedValue(summary([{ ...PAN, status: 'approved' }]));
    renderPanel();
    const pan = await row('PAN card');
    expect(within(pan).queryByRole('button', { name: 'Approve' })).toBeNull();
    expect(within(pan).getByRole('button', { name: 'Reject' })).toBeInTheDocument();
  });

  test('says when nothing has been sent yet', async () => {
    vi.mocked(checksForReview).mockResolvedValue(summary([]));
    renderPanel();
    expect(await within(panel()).findByText('Nothing sent yet.')).toBeInTheDocument();
  });

  test('approving names the upload the reviewer looked at', async () => {
    const user = userEvent.setup();
    vi.mocked(checksForReview)
      .mockResolvedValueOnce(summary([PAN]))
      .mockResolvedValue(summary([{ ...PAN, status: 'approved' }]));
    vi.mocked(decideCheck).mockResolvedValue({ ...PAN, status: 'approved' });
    renderPanel();

    await user.click(within(await row('PAN card')).getByRole('button', { name: 'Approve' }));

    expect(decideCheck).toHaveBeenCalledWith(ID, 'identity', {
      status: 'approved',
      uploadedAt: PAN.uploadedAt,
    });
    await waitFor(async () => expect(await row('PAN card')).toHaveTextContent('Approved'));
    // The pressed button is gone: focus lands on what happened, not the top of the page.
    const said = await within(await row('PAN card')).findByRole('status');
    await waitFor(() => expect(said).toHaveFocus());
    expect(within(await row('PAN card')).getByRole('status')).toHaveTextContent('Approved.');
  });

  test('rejecting needs a note the owner can act on', async () => {
    const user = userEvent.setup();
    vi.mocked(checksForReview).mockResolvedValue(summary([PAN]));
    vi.mocked(decideCheck).mockResolvedValue({
      ...PAN,
      status: 'rejected',
      reviewerNote: 'The photo is too blurry to read.',
    });
    renderPanel();

    const pan = await row('PAN card');
    await user.type(within(pan).getByLabelText('Note for the owner'), 'blurry');
    await user.click(within(pan).getByRole('button', { name: 'Reject' }));
    expect(within(pan).getByRole('alert')).toHaveTextContent(
      'Tell the owner what to fix, in at least 10 characters.',
    );
    expect(decideCheck).not.toHaveBeenCalled();

    await user.clear(within(pan).getByLabelText('Note for the owner'));
    await user.type(
      within(pan).getByLabelText('Note for the owner'),
      'The photo is too blurry to read.',
    );
    await user.click(within(pan).getByRole('button', { name: 'Reject' }));
    expect(decideCheck).toHaveBeenCalledWith(ID, 'identity', {
      status: 'rejected',
      note: 'The photo is too blurry to read.',
      uploadedAt: PAN.uploadedAt,
    });
  });

  test('a file the owner replaced meanwhile is loaded again, not approved', async () => {
    const user = userEvent.setup();
    const replaced = { ...PAN, fileName: 'new-pan.pdf', uploadedAt: '2026-12-11T09:00:00.000Z' };
    vi.mocked(checksForReview)
      .mockResolvedValueOnce(summary([PAN]))
      .mockResolvedValue(summary([replaced]));
    vi.mocked(decideCheck).mockRejectedValue(
      new ApiError(
        409,
        'The owner sent a new file since you opened this one. Look at the new file first.',
      ),
    );
    renderPanel();

    await user.click(within(await row('PAN card')).getByRole('button', { name: 'Approve' }));

    const pan = await row('PAN card');
    expect(await within(pan).findByRole('alert')).toHaveTextContent('Look at the new file first.');
    expect(await within(pan).findByRole('link', { name: /new-pan\.pdf/ })).toBeInTheDocument();
    expect(checksForReview).toHaveBeenCalledTimes(2);
  });

  test('a failed load says so and can be tried again', async () => {
    const user = userEvent.setup();
    vi.mocked(checksForReview)
      .mockRejectedValueOnce(new Error('Could not load the evidence.'))
      .mockResolvedValue(summary([PAN], true));
    renderPanel();

    expect(await within(panel()).findByRole('alert')).toHaveTextContent(
      'Could not load the evidence.',
    );
    await user.click(within(panel()).getByRole('button', { name: 'Try again' }));
    expect(await row('PAN card')).toBeInTheDocument();
    expect(panel()).toHaveTextContent('Badge on');
  });
});
