import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';

vi.mock('../services.api', () => ({ fieldClass: 'field', serviceCall: vi.fn() }));

import type { ServiceProviderReviewItem } from '@buybuild/contracts/types';
import { ServiceAdminCatalogue } from '../components/ServiceAdminCatalogue';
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
};

const renderList = (rows: ServiceProviderReviewItem[]) => {
  vi.mocked(serviceCall).mockResolvedValue(rows);
  render(<ServiceAdminCatalogue categories={[]} run={vi.fn()} busy={false} />);
};

const visibility = async (name: string) =>
  within(
    (await screen.findByRole('heading', { name })).closest('form') as HTMLFormElement,
  ).getByLabelText('Visibility') as HTMLSelectElement;

describe('the team’s provider review list', () => {
  afterEach(cleanup);

  test('says it is loading, not that there is nothing to review', () => {
    vi.mocked(serviceCall).mockReturnValue(new Promise(() => {}));
    render(<ServiceAdminCatalogue categories={[]} run={vi.fn()} busy={false} />);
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
});
