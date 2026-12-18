import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AgentApplicationReview, ApprovedAgent } from '@buybuild/contracts/types';
import * as admin from '../admin.api';
import { AgentApplicationCard } from '../components/AgentApplicationCard';
import { ApplicationDocuments } from '../components/ApplicationReview';
import { VerifiedAgentDesignations } from '../components/VerifiedAgentDesignations';

const RERA = 'PRM/KA/RERA/1251/310/AG/241205/004';

const APPLICANT: AgentApplicationReview = {
  id: 'app-1',
  referenceNumber: 'BNB-AGENT-0001',
  agentType: 'independent_agent',
  status: 'submitted',
  primaryCity: 'Dharwad',
  aadhaarLast4: '0123',
  panLast4: '234F',
  displayName: 'Asha Realty',
  applicantName: 'Asha Rao',
  applicantPhone: '+919800000301',
  submittedAt: '2026-12-01T00:00:00.000Z',
  reraNumber: RERA,
  reraState: 'Karnataka',
  reraVerifiedAt: null,
};

const AGENT: ApprovedAgent = {
  id: 'app-2',
  referenceNumber: 'BNB-AGENT-0002',
  displayName: 'Ravi Homes',
  applicantName: 'Ravi',
  primaryCity: 'Hubballi',
  reviewedAt: '2026-10-01T00:00:00.000Z',
  bnbVerifiedAt: null,
  bnbVerifiedReason: null,
  reraNumber: RERA,
  reraState: 'Karnataka',
  reraVerifiedAt: null,
};

afterEach(() => vi.restoreAllMocks());

const box = () => screen.getByRole('checkbox', { name: /checked on the state register/i });

function renderApplicant(application: AgentApplicationReview) {
  vi.spyOn(admin, 'fetchAgentApplicationDocuments').mockResolvedValue([]);
  render(<AgentApplicationCard application={application} onDecide={vi.fn()} />);
}

async function renderApproved(agent: ApprovedAgent) {
  vi.spyOn(admin, 'fetchApprovedAgents').mockResolvedValue([agent]);
  render(<VerifiedAgentDesignations />);
  await screen.findByText('Ravi Homes');
}

describe.each([
  ['an applicant', (rera: Partial<ApprovedAgent>) => renderApplicant({ ...APPLICANT, ...rera })],
  ['an approved agent', (rera: Partial<ApprovedAgent>) => renderApproved({ ...AGENT, ...rera })],
])('the RERA checkbox for %s', (_who, show) => {
  it('is disabled when there is no number', async () => {
    await show({ reraNumber: null, reraState: null });

    expect(box()).toBeDisabled();
    expect(screen.getByText(/no RERA number given/i)).toBeInTheDocument();
  });

  it('shows the number and state, and verifies the number it shows', async () => {
    const user = userEvent.setup();
    const verify = vi.spyOn(admin, 'verifyAgentRera').mockResolvedValue({
      reraNumber: RERA,
      reraState: 'Karnataka',
      reraVerifiedAt: '2026-12-13T00:00:00.000Z',
    });
    await show({});

    expect(
      screen.getByText(new RegExp(`${RERA.replace(/\//g, '\\/')} \\(Karnataka\\)`)),
    ).toBeInTheDocument();
    await user.click(box());

    expect(verify).toHaveBeenCalledWith(expect.stringMatching(/^app-/), true, RERA, 'Karnataka');
    await vi.waitFor(() => expect(box()).toBeChecked());
  });

  it('cannot be clicked again while the server is answering', async () => {
    const user = userEvent.setup();
    vi.spyOn(admin, 'verifyAgentRera').mockReturnValue(new Promise(() => {}));
    await show({});

    await user.click(box());
    await user.click(box());

    // Busy, not disabled: focus stays on the box for a keyboard user, and a second click does nothing.
    expect(box()).toHaveAttribute('aria-disabled', 'true');
    expect(box()).toHaveFocus();
    expect(admin.verifyAgentRera).toHaveBeenCalledTimes(1);
  });

  it('rolls back and says why when the server refuses', async () => {
    const user = userEvent.setup();
    vi.spyOn(admin, 'verifyAgentRera').mockRejectedValue(
      new Error(
        'The agent changed their RERA number since you opened it. Reload and check the new one.',
      ),
    );
    await show({});

    await user.click(box());

    expect(await screen.findByRole('alert')).toHaveTextContent(/changed their RERA number/);
    expect(box()).not.toBeChecked();
    expect(box()).not.toHaveAttribute('aria-disabled');
  });

  it('unticks a verified number without naming it', async () => {
    const user = userEvent.setup();
    const verify = vi
      .spyOn(admin, 'verifyAgentRera')
      .mockResolvedValue({ reraNumber: RERA, reraState: 'Karnataka', reraVerifiedAt: null });
    await show({ reraVerifiedAt: '2026-12-01T00:00:00.000Z' });

    expect(box()).toBeChecked();
    await user.click(box());

    expect(verify).toHaveBeenCalledWith(expect.stringMatching(/^app-/), false, RERA, 'Karnataka');
    await vi.waitFor(() => expect(box()).not.toBeChecked());
  });
});

it('an applicant card follows fresh data from the queue, not the tick it showed before', async () => {
  const user = userEvent.setup();
  vi.spyOn(admin, 'fetchAgentApplicationDocuments').mockResolvedValue([]);
  vi.spyOn(admin, 'verifyAgentRera').mockResolvedValue({
    reraNumber: RERA,
    reraState: 'Karnataka',
    reraVerifiedAt: '2026-12-13T00:00:00.000Z',
  });
  const { rerender } = render(<AgentApplicationCard application={APPLICANT} onDecide={vi.fn()} />);
  await user.click(box());
  await vi.waitFor(() => expect(box()).toBeChecked());

  rerender(
    <AgentApplicationCard
      application={{ ...APPLICANT, reraNumber: `${RERA}9` }}
      onDecide={vi.fn()}
    />,
  );

  expect(box()).not.toBeChecked();
});

it('follows the agent when the list hands it fresh data, not the tick it showed before', async () => {
  const user = userEvent.setup();
  vi.spyOn(admin, 'verifyAgentRera').mockResolvedValue({
    reraNumber: RERA,
    reraState: 'Karnataka',
    reraVerifiedAt: '2026-12-13T00:00:00.000Z',
  });
  // Meanwhile the agent changed the number, which cleared verification on the server.
  vi.spyOn(admin, 'setAgentDesignation').mockResolvedValue({
    ...AGENT,
    reraNumber: `${RERA}9`,
    bnbVerifiedAt: '2026-12-13T00:00:00.000Z',
    bnbVerifiedReason: 'Ten closed deals, office visited.',
  });
  await renderApproved(AGENT);

  await user.click(box());
  await vi.waitFor(() => expect(box()).toBeChecked());
  await user.click(screen.getByRole('button', { name: 'Grant Buy N Build Verified' }));
  await user.type(
    screen.getByLabelText('Why does this agent earn it?'),
    'Ten closed deals, office visited.',
  );
  await user.click(screen.getByRole('button', { name: 'Grant' }));

  await screen.findByText(/Buy N Build Verified Agent since/);
  expect(box()).not.toBeChecked();
  expect(box()).toHaveAccessibleName(new RegExp(`${RERA.replace(/\//g, '\\/')}9`));
});

describe('verifyAgentRera', () => {
  it('posts the number it checked and reads the answer', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          reraNumber: RERA,
          reraState: 'Goa',
          reraVerifiedAt: '2026-12-13T00:00:00.000Z',
        }),
        {
          status: 200,
        },
      ),
    );

    const rera = await admin.verifyAgentRera('app-1', true, RERA, 'Goa');

    expect(rera.reraVerifiedAt).toBe('2026-12-13T00:00:00.000Z');
    const [url, init] = fetch.mock.calls[0]!;
    expect(String(url)).toBe('/v1/agent-applications/admin/app-1/rera-verified');
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({
      isVerified: true,
      reraNumber: RERA,
      reraState: 'Goa',
    });
  });

  it("throws the server's message", async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          type: 'about:blank',
          title: 'Conflict',
          status: 409,
          code: 'RERA_NUMBER_MISSING',
          detail: 'This agent has not given a RERA number to check.',
        }),
        {
          status: 409,
        },
      ),
    );

    await expect(admin.verifyAgentRera('app-1', true, RERA, 'Goa')).rejects.toThrow(
      'not given a RERA number',
    );
  });
});

it('labels a RERA certificate for the reviewer', async () => {
  render(
    <ApplicationDocuments
      applicationId="app-1"
      load={async () => [
        {
          id: 'doc-1',
          kind: 'rera_certificate',
          contentType: 'application/pdf',
          sizeBytes: 8,
          originalName: 'rera.pdf',
          uploadedAt: '2026-12-13T00:00:00.000Z',
        },
      ]}
      fileUrl={(id) => `/files/${id}`}
    />,
  );

  expect(await screen.findByRole('link', { name: 'RERA certificate' })).toBeInTheDocument();
});

it('labels an authorization letter for the reviewer', async () => {
  render(
    <ApplicationDocuments
      applicationId="app-1"
      load={async () => [
        {
          id: 'doc-2',
          kind: 'authorization_letter',
          contentType: 'application/pdf',
          sizeBytes: 8,
          originalName: 'letter.pdf',
          uploadedAt: '2026-12-13T00:00:00.000Z',
        },
      ]}
      fileUrl={(id) => `/files/${id}`}
    />,
  );

  expect(await screen.findByRole('link', { name: 'Authorization letter' })).toBeInTheDocument();
});
