import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import type { AgentApplicationStatus } from '@buybuild/contracts/types';
import {
  detailsErrors,
  emptyOnboardingForm,
  resumeForm,
  toSubmitRequest,
  type OnboardingForm,
} from '../onboarding-form';
import { ReviewStep } from '../components/steps/ReviewStep';
import { DetailsStep } from '../components/steps/DetailsStep';
import { IdentityStep } from '../components/steps/IdentityStep';
import { AgentReraCard } from '../components/AgentReraCard';

const RERA = 'PRM/KA/RERA/1251/310/AG/241205/004';

const form = (patch: Partial<OnboardingForm>): OnboardingForm => ({
  ...emptyOnboardingForm('Asha Rao'),
  primaryCity: 'Dharwad',
  ...patch,
});

const APPROVED: AgentApplicationStatus = {
  referenceNumber: 'BNB-AGENT-0001',
  status: 'approved',
  agentType: 'independent_agent',
  primaryCity: 'Dharwad',
  submittedAt: '2026-11-01T00:00:00.000Z',
  reviewerFeedback: null,
  reraNumber: null,
  reraState: null,
  reraVerifiedAt: null,
};

/** One answer per call, in order; records what was sent. */
function serve(...answers: [number, unknown][]) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
    const [status, body] = answers.shift() ?? [500, { title: 'No more answers' }];
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    });
  });
}

/** An RFC 9457 problem document, as the API answers errors. */
const problem = (status: number, code: string, detail: string) => ({
  type: 'about:blank',
  title: 'Error',
  status,
  code,
  detail,
});

afterEach(() => vi.restoreAllMocks());

describe('RERA in the application wizard', () => {
  it('sends rera when both are filled, and clears it when both are empty', () => {
    // Empty clears on the server: how an applicant sent back for more info removes a number.
    expect(toSubmitRequest(form({})).rera).toEqual({ number: '', state: '' });
    expect(toSubmitRequest(form({ reraNumber: ' ', reraState: ' ' })).rera).toEqual({
      number: '',
      state: '',
    });
    expect(toSubmitRequest(form({ reraNumber: RERA })).rera).toBeUndefined();
    expect(toSubmitRequest(form({ reraState: 'Karnataka' })).rera).toBeUndefined();
    expect(
      toSubmitRequest(form({ reraNumber: ` ${RERA.toLowerCase()} `, reraState: ' Karnataka ' }))
        .rera,
    ).toEqual({
      number: RERA,
      state: 'Karnataka',
    });
  });

  it('asks for the other half when only one is filled, and checks the number the way the server does', () => {
    expect(detailsErrors(form({}))).toEqual({});
    expect(detailsErrors(form({ reraNumber: RERA, reraState: 'Karnataka' }))).toEqual({});
    expect(detailsErrors(form({ reraNumber: RERA.toLowerCase(), reraState: 'Karnataka' }))).toEqual(
      {},
    );
    expect(detailsErrors(form({ reraNumber: RERA })).reraState).toMatch(/state/i);
    expect(detailsErrors(form({ reraState: 'Karnataka' })).reraNumber).toMatch(/number/i);
    expect(detailsErrors(form({ reraNumber: 'PRM#KA 12', reraState: 'Goa' })).reraNumber).toMatch(
      /letters, digits/i,
    );
    expect(
      detailsErrors(form({ reraNumber: 'A'.repeat(61), reraState: 'Goa' })).reraNumber,
    ).toBeDefined();
    expect(detailsErrors(form({ reraNumber: RERA, reraState: 'Go\ta' })).reraState).toBeDefined();
    expect(
      detailsErrors(form({ reraNumber: RERA, reraState: 'K'.repeat(61) })).reraState,
    ).toBeDefined();
  });

  it('a resumed application brings back its agent type and stored RERA', () => {
    const resumed = resumeForm(form({}), {
      ...APPROVED,
      status: 'more_info_required',
      agentType: 'agency_owner',
      reraNumber: RERA,
      reraState: 'Karnataka',
    });
    expect([resumed.agentType, resumed.reraNumber, resumed.reraState]).toEqual([
      'agency_owner',
      RERA,
      'Karnataka',
    ]);
    expect(
      resumeForm(form({ reraNumber: 'X' }), { ...APPROVED, reraNumber: null, reraState: null })
        .reraNumber,
    ).toBe('');
  });

  it('shows the RERA details on the review step', () => {
    render(
      <MemoryRouter>
        <ReviewStep
          form={form({
            reraNumber: RERA.toLowerCase(),
            reraState: 'Karnataka',
            aadhaarNumber: '234567890123',
            panNumber: 'ABCDE1234F',
          })}
          onChange={vi.fn()}
          onEditStep={vi.fn()}
          onSubmitted={vi.fn()}
        />
      </MemoryRouter>,
    );
    const value = screen.getByText(`${RERA} (Karnataka)`);
    expect(value.previousElementSibling).toHaveTextContent('RERA');
  });

  it('has labelled, optional RERA fields on the details step', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<DetailsStep form={form({})} onChange={onChange} onNext={vi.fn()} onBack={vi.fn()} />);

    await user.type(screen.getByLabelText(/RERA registration number \(optional\)/i), 'P');
    expect(onChange).toHaveBeenLastCalledWith({ reraNumber: 'P' });
    await user.type(screen.getByLabelText(/RERA state/i), 'G');
    expect(onChange).toHaveBeenLastCalledWith({ reraState: 'G' });
  });

  it('will not continue with a number and no state', async () => {
    const user = userEvent.setup();
    const onNext = vi.fn();
    render(
      <DetailsStep
        form={form({ reraNumber: RERA })}
        onChange={vi.fn()}
        onNext={onNext}
        onBack={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: /continue to identity/i }));
    expect(onNext).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/RERA state/i)).toHaveAttribute('aria-invalid', 'true');
  });

  it('uploads an optional RERA certificate on the identity step', async () => {
    const user = userEvent.setup();
    const fetch = serve(
      [200, []],
      [
        200,
        {
          id: '3f1c1d6e-1111-4a4a-9b9b-000000000001',
          kind: 'rera_certificate',
          contentType: 'application/pdf',
          sizeBytes: 8,
          originalName: 'rera.pdf',
          uploadedAt: '2026-12-13T00:00:00.000Z',
        },
      ],
    );
    render(<IdentityStep form={form({})} onChange={vi.fn()} onNext={vi.fn()} onBack={vi.fn()} />);

    const input = await screen.findByLabelText('RERA certificate (optional)');
    await user.upload(input, new File(['%PDF-1.4'], 'rera.pdf', { type: 'application/pdf' }));

    expect(await screen.findByText(/rera\.pdf/)).toBeInTheDocument();
    expect(String(fetch.mock.calls[1]![0])).toContain(
      '/v1/agent-applications/documents/rera_certificate',
    );
  });

  it.each(['builder_representative', 'developer_representative'] as const)(
    'offers an optional authorization letter to a %s',
    async (agentType) => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('[]', { status: 200 }));
      render(
        <IdentityStep form={form({ agentType })} onChange={vi.fn()} onNext={vi.fn()} onBack={vi.fn()} />,
      );
      expect(await screen.findByLabelText('Authorization letter (optional)')).toBeInTheDocument();
      expect(
        screen.getByText('A letter on the company letterhead saying you represent the builder'),
      ).toBeInTheDocument();
    },
  );

  it('does not offer it to an independent agent', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('[]', { status: 200 }));
    render(<IdentityStep form={form({})} onChange={vi.fn()} onNext={vi.fn()} onBack={vi.fn()} />);
    await screen.findByLabelText('RERA certificate (optional)');
    expect(screen.queryByLabelText('Authorization letter (optional)')).not.toBeInTheDocument();
  });
});

describe('an approved agent adding their RERA number', () => {
  it('saves it, showing that it is saving, then says it is not yet checked', async () => {
    const user = userEvent.setup();
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_input, init) => {
      if (init?.method !== 'PUT') return new Response(JSON.stringify(APPROVED), { status: 200 });
      await held;
      return new Response(
        JSON.stringify({ ...APPROVED, reraNumber: RERA, reraState: 'Karnataka' }),
        { status: 200 },
      );
    });
    render(<AgentReraCard />);

    await user.type(await screen.findByLabelText(/RERA registration number/i), RERA.toLowerCase());
    await user.type(screen.getByLabelText(/RERA state/i), 'Karnataka');
    await user.click(screen.getByRole('button', { name: 'Save RERA number' }));

    const busy = screen.getByRole('button', { name: 'Saving…' });
    expect(busy).toHaveAttribute('aria-disabled', 'true');
    expect(busy).toHaveFocus();
    await user.click(busy);
    expect(fetch.mock.calls.filter(([, call]) => call?.method === 'PUT')).toHaveLength(1);
    // Edits wait for the save: the answer for the earlier values would overwrite them.
    await user.type(screen.getByLabelText(/RERA state/i), 'x');
    expect(screen.getByLabelText(/RERA state/i)).toHaveValue('Karnataka');
    release();

    expect(await screen.findByText(/not yet checked/i)).toBeInTheDocument();
    expect(screen.getByText(RERA)).toBeInTheDocument();
    const [url, init] = fetch.mock.calls.find(([, call]) => call?.method === 'PUT')!;
    expect(String(url)).toBe('/v1/agent-applications/rera');
    expect(JSON.parse(String(init!.body))).toEqual({
      number: RERA.toLowerCase(),
      state: 'Karnataka',
    });
  });

  it('asks for the state before sending a number without one, and takes focus there', async () => {
    const user = userEvent.setup();
    const fetch = serve([200, APPROVED]);
    render(<AgentReraCard />);

    await user.type(await screen.findByLabelText(/RERA registration number/i), RERA);
    await user.click(screen.getByRole('button', { name: 'Save RERA number' }));

    expect(screen.getByLabelText(/RERA state/i)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText(/RERA state/i)).toHaveFocus();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('stops saying saved once the agent edits again', async () => {
    const user = userEvent.setup();
    serve(
      [200, APPROVED],
      [200, { ...APPROVED, reraNumber: RERA, reraState: 'Goa' }],
      [200, { ...APPROVED, reraNumber: RERA, reraState: 'Goax' }],
    );
    render(<AgentReraCard />);

    await user.type(await screen.findByLabelText(/RERA registration number/i), RERA);
    await user.type(screen.getByLabelText(/RERA state/i), 'Goa');
    await user.click(screen.getByRole('button', { name: 'Save RERA number' }));
    expect(await screen.findByText('Saved.')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/RERA state/i), 'x');
    expect(screen.queryByText('Saved.')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save RERA number' }));
    expect(await screen.findByText('Saved.')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/RERA registration number/i), 'x');
    expect(screen.queryByText('Saved.')).not.toBeInTheDocument();
  });

  it('shows a loading state while it fetches', async () => {
    vi.spyOn(globalThis, 'fetch').mockReturnValue(new Promise(() => {}));
    render(<AgentReraCard />);

    expect(screen.getByRole('status', { name: 'Loading your RERA details' })).toBeInTheDocument();
  });

  it("shows the server's 400 message", async () => {
    const user = userEvent.setup();
    serve(
      [200, APPROVED],
      [
        400,
        problem(
          400,
          'RERA_STATE_REQUIRED',
          'Choose the state whose RERA register lists your number.',
        ),
      ],
    );
    render(<AgentReraCard />);

    await user.type(await screen.findByLabelText(/RERA registration number/i), RERA);
    await user.type(screen.getByLabelText(/RERA state/i), 'Karnataka');
    await user.click(screen.getByRole('button', { name: 'Save RERA number' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Choose the state whose RERA register lists your number.',
    );
    expect(screen.getByRole('button', { name: 'Save RERA number' })).toBeEnabled();
  });

  it('shows a verified number as verified, filled in to change', async () => {
    serve([
      200,
      {
        ...APPROVED,
        reraNumber: RERA,
        reraState: 'Karnataka',
        reraVerifiedAt: '2026-12-01T00:00:00.000Z',
      },
    ]);
    render(<AgentReraCard />);

    expect(await screen.findByText(/verified on the state register/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/RERA registration number/i)).toHaveValue(RERA);
    expect(screen.getByLabelText(/RERA state/i)).toHaveValue('Karnataka');
  });

  it('says so when it cannot load and can try again, and shows nothing for an account that is not approved', async () => {
    const user = userEvent.setup();
    serve([500, problem(500, 'INTERNAL', 'Could not load your application.')], [200, APPROVED]);
    const { unmount } = render(<AgentReraCard />);
    expect(await screen.findByText(/could not load/i)).toBeInTheDocument();
    // An optional card: a quiet message with a way back, not an alarm on the dashboard.
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByLabelText(/RERA registration number/i)).toBeInTheDocument();
    unmount();

    serve([200, { ...APPROVED, status: 'submitted' }]);
    const { container } = render(<AgentReraCard />);
    await vi.waitFor(() => expect(container).toBeEmptyDOMElement());
  });
});
