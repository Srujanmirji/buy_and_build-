import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';

vi.mock('../services.api', () => ({ fieldClass: 'field', serviceCall: vi.fn() }));
vi.mock('../../../shared/api/provider-checks.api', async (original) => ({
  ...(await original<typeof import('../../../shared/api/provider-checks.api')>()),
  checksForReview: vi
    .fn()
    .mockResolvedValue({ kinds: ['identity'], checks: [], isVerified: false }),
  decideCheck: vi.fn(),
}));

import type { ServiceProviderReviewItem } from '@buybuild/contracts/types';
import { checksForReview, decideCheck } from '../../../shared/api/provider-checks.api';
import { ProviderCheckQueue } from '../components/ProviderCheckQueue';
import { ProviderReview } from '../components/ServiceAdminCatalogue';
import { serviceCall } from '../services.api';

const ROW: ServiceProviderReviewItem = {
  id: '9b2f1c4e-0000-4000-8000-0000000000e1',
  listingCode: 'SRV-2026-000001',
  businessName: 'Hubli Plumbing Works',
  category: 'plumbers',
  city: 'Dharwad',
  status: 'published',
  isVerified: false,
  reviewerFeedback: null,
  editedSinceReview: false,
  pendingCheckCount: 0,
};

const renderList = (
  rows: ServiceProviderReviewItem[],
  run = vi.fn().mockResolvedValue(undefined),
  canSeeEvidence = true,
) => {
  vi.mocked(serviceCall).mockResolvedValue(rows);
  render(<ProviderReview run={run} busy={false} canSeeEvidence={canSeeEvidence} />);
  return run;
};

const visibility = async (name: string) =>
  within(
    (await screen.findByRole('heading', { name })).closest('form') as HTMLFormElement,
  ).getByLabelText('Visibility') as HTMLSelectElement;

describe('the team’s provider review list', () => {
  afterEach(cleanup);

  test('says it is loading, not that there is nothing to review', () => {
    vi.mocked(serviceCall).mockReturnValue(new Promise(() => {}));
    render(<ProviderReview run={vi.fn()} busy={false} canSeeEvidence />);
    expect(screen.getByRole('status')).toHaveTextContent(/Loading/);
    expect(screen.queryByText('No providers to review.')).toBeNull();
  });

  test('a business waiting for review has no Visibility chosen for the reviewer', async () => {
    renderList([{ ...ROW, status: 'pending_review' }]);
    const select = await visibility(ROW.businessName);
    expect(select.value).toBe('');
    expect([...select.options].map((o) => o.textContent)).toEqual([
      'Choose…',
      'Publish',
      'Keep paused',
    ]);
  });

  test('a business its owner paused can only be paused by the team, never published', async () => {
    renderList([{ ...ROW, status: 'unavailable' }]);
    const select = await visibility(ROW.businessName);
    expect([...select.options].map((o) => o.value)).toEqual(['paused']);
    expect(screen.getByText(/Paused by owner/)).toBeInTheDocument();
  });

  test('shows the real status and marks an edit since the last review', async () => {
    renderList([{ ...ROW, editedSinceReview: true }]);
    expect(await screen.findByText('Edited since last review')).toBeInTheDocument();
    expect(screen.getByText(/Live/)).toBeInTheDocument();
  });

  test.each([
    ['moderators', () => <ProviderReview run={vi.fn()} busy={false} canSeeEvidence />],
    ['verifiers', () => <ProviderCheckQueue />],
  ])('%s see whose evidence is waiting, until it is decided', async (_who, view) => {
    const user = userEvent.setup();
    const check = {
      kind: 'identity' as const,
      reference: '••••••234F',
      fileName: 'pan-card.pdf',
      status: 'pending' as const,
      reviewerNote: null,
      uploadedAt: '2026-12-10T10:00:00.123Z',
      reviewedAt: null,
    };
    vi.mocked(serviceCall).mockResolvedValue([
      { ...ROW, pendingCheckCount: 1 },
      { ...ROW, id: '9b2f1c4e-0000-4000-8000-0000000000e2', businessName: 'Nothing Sent' },
    ]);
    let status: 'pending' | 'approved' = 'pending';
    vi.mocked(checksForReview).mockImplementation(async (id) => ({
      kinds: ['identity'],
      checks: id === ROW.id ? [{ ...check, status }] : [],
      isVerified: false,
    }));
    vi.mocked(decideCheck).mockImplementation(async () => {
      status = 'approved';
      return { ...check, status };
    });
    render(view());

    expect(await screen.findAllByText('Evidence waiting')).toHaveLength(1);
    const show = screen.queryByRole('button', { name: `Show evidence from ${ROW.businessName}` });
    if (show) await user.click(show);
    await user.click(await screen.findByRole('button', { name: 'Approve' }));

    await waitFor(() => expect(screen.queryByText('Evidence waiting')).toBeNull());
  });

  test('the flag stays while a file sent after the list loaded is still undecided', async () => {
    const user = userEvent.setup();
    const sent = (kind: 'identity' | 'gstin', status: 'pending' | 'approved') => ({
      kind,
      reference: 'REF-1',
      fileName: `${kind}.pdf`,
      status,
      reviewerNote: null,
      uploadedAt: '2026-12-10T10:00:00.123Z',
      reviewedAt: null,
    });
    const answer = (checks: ReturnType<typeof sent>[]) => ({
      kinds: ['identity' as const, 'gstin' as const],
      checks,
      isVerified: false,
    });
    vi.mocked(serviceCall).mockResolvedValue([{ ...ROW, pendingCheckCount: 1 }]);
    vi.mocked(checksForReview)
      .mockResolvedValueOnce(answer([sent('identity', 'pending')]))
      .mockResolvedValue(answer([sent('identity', 'approved'), sent('gstin', 'pending')]));
    vi.mocked(decideCheck).mockResolvedValue(sent('identity', 'approved'));
    render(<ProviderReview run={vi.fn()} busy={false} canSeeEvidence />);

    await user.click(await screen.findByRole('button', { name: 'Approve' }));

    expect(await screen.findByText(/gstin\.pdf/)).toBeInTheDocument();
    expect(screen.getByText('Evidence waiting')).toBeInTheDocument();
  });

  test('the badge is no longer a box to tick: the review sends status and reason only', async () => {
    const user = userEvent.setup();
    const run = renderList([{ ...ROW, isVerified: true }]);
    const form = (await screen.findByRole('heading', { name: ROW.businessName })).closest(
      'form',
    ) as HTMLFormElement;

    expect(within(form).queryByRole('checkbox')).toBeNull();
    expect(screen.queryByText(/Evidence checked/)).toBeNull();
    await user.type(within(form).getByLabelText('Review reason'), 'Photos match the address.');
    await user.click(within(form).getByRole('button', { name: 'Save review' }));

    expect(run).toHaveBeenCalledWith(
      `/admin/providers/${ROW.id}`,
      { status: 'published', reason: 'Photos match the address.' },
      'PUT',
    );
  });

  test('each business shows its evidence beside the review', async () => {
    renderList([ROW]);
    expect(
      await screen.findByRole('region', { name: `Evidence from ${ROW.businessName}` }),
    ).toBeInTheDocument();
  });

  test('a reviewer who may not open evidence is not shown an empty panel for it', async () => {
    renderList([ROW], undefined, false);
    await screen.findByRole('heading', { name: ROW.businessName });
    expect(screen.queryByRole('region', { name: /Evidence from/ })).toBeNull();
  });
});
