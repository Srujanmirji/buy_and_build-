import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../features/admin/admin.api');
vi.mock('../features/services/services.api', async (original) => ({
  ...(await original<typeof import('../features/services/services.api')>()),
  serviceCall: vi.fn(),
}));
vi.mock('../features/services/components/ProviderEvidencePanel', () => ({
  ProviderEvidencePanel: ({ businessName }: { businessName: string }) => (
    <p>evidence of {businessName}</p>
  ),
}));

import { serviceCall } from '../features/services/services.api';
import { fetchAgentApplications, fetchApprovedAgents, fetchSellerApplications } from '../features/admin/admin.api';
import VerifyPage from '../app/verify/VerifyPage';

const PROVIDER = { id: 'p1', businessName: 'Local repairs', status: 'pending_review', city: 'Hubballi' };

describe('The verification team’s page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(fetchSellerApplications).mockResolvedValue([]);
    vi.mocked(fetchAgentApplications).mockResolvedValue([]);
    vi.mocked(serviceCall).mockResolvedValue([]);
  });

  it('shows the applications queue without the designations an admin grants', async () => {
    render(<VerifyPage />);

    expect(await screen.findByTestId('seller-applications')).toBeInTheDocument();
    expect(screen.queryByTestId('approved-agents')).not.toBeInTheDocument();
    expect(fetchApprovedAgents).not.toHaveBeenCalled();
  });

  it('lists each services business with its evidence', async () => {
    vi.mocked(serviceCall).mockResolvedValue([PROVIDER]);
    render(<VerifyPage />);

    expect(await screen.findByText('evidence of Local repairs')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Local repairs' })).toBeInTheDocument();
  });

  it('says when there are no businesses to check', async () => {
    render(<VerifyPage />);

    expect(await screen.findByText('No services businesses to check.')).toBeInTheDocument();
  });

  it('offers a retry when the businesses cannot be loaded', async () => {
    const user = userEvent.setup();
    vi.mocked(serviceCall)
      .mockRejectedValueOnce(new Error('Could not load businesses.'))
      .mockResolvedValue([PROVIDER]);
    render(<VerifyPage />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load businesses.');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('evidence of Local repairs')).toBeInTheDocument();
  });
});
