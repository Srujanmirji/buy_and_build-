import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ApprovedAgent } from '@buybuild/contracts/types';
import * as admin from '../admin.api';
import { VerifiedAgentDesignations } from '../components/VerifiedAgentDesignations';

const AGENT: ApprovedAgent = {
  id: 'app-1',
  referenceNumber: 'AG-2026-0001',
  displayName: 'Asha Realty',
  applicantName: 'Asha',
  primaryCity: 'Dharwad',
  reviewedAt: '2026-10-01T00:00:00.000Z',
  bnbVerifiedAt: null,
  bnbVerifiedReason: null,
};

afterEach(() => vi.restoreAllMocks());

describe('granting the Buy N Build Verified Agent badge', () => {
  it('needs a written reason, then shows the agent as designated', async () => {
    const user = userEvent.setup();
    vi.spyOn(admin, 'fetchApprovedAgents').mockResolvedValue([AGENT]);
    const set = vi.spyOn(admin, 'setAgentDesignation').mockResolvedValue({
      ...AGENT,
      bnbVerifiedAt: '2026-11-02T00:00:00.000Z',
      bnbVerifiedReason: 'Ten closed deals, office visited.',
    });
    render(<VerifiedAgentDesignations />);

    await user.click(await screen.findByRole('button', { name: 'Grant Buy N Build Verified' }));
    const grant = screen.getByRole('button', { name: 'Grant' });
    expect(grant).toBeDisabled();
    expect(grant).toHaveAccessibleDescription(/at least \d+ characters/);

    await user.type(screen.getByLabelText('Why does this agent earn it?'), 'Ten closed deals, office visited.');
    await user.click(grant);

    expect(set).toHaveBeenCalledWith('app-1', true, 'Ten closed deals, office visited.');
    expect(await screen.findByText(/Buy N Build Verified Agent since/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Revoke badge' })).toBeInTheDocument();
  });

  it('says when there are no approved agents yet', async () => {
    vi.spyOn(admin, 'fetchApprovedAgents').mockResolvedValue([]);
    render(<VerifiedAgentDesignations />);

    expect(await screen.findByText('No approved agents yet.')).toBeInTheDocument();
  });
});
