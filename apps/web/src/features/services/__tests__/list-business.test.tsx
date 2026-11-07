import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { ListYourBusinessPage } from '../routes/ListYourBusinessPage';

vi.mock('../services.api', () => ({
  catalogue: vi.fn().mockResolvedValue({
    categories: [{ slug: 'plumbers', name: 'Plumbing', group: 'Repairs', isActive: true }],
    services: [],
  }),
  mutateService: vi.fn().mockResolvedValue({ id: '11111111-1111-4111-8111-111111111111' }),
  myBusinesses: vi.fn().mockResolvedValue([]),
  serviceCall: vi.fn().mockResolvedValue({ profile: null, portfolio: [] }),
}));

vi.mock('../providers-search.api', () => ({
  listProvider: vi.fn(),
  searchProviders: vi.fn(),
}));

vi.mock('../../../shared/api/geo.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../shared/api/geo.api')>()),
  listDistrictAreas: vi.fn().mockResolvedValue({ district: 'Dharwad', areas: ['Vidyanagar'] }),
}));

// A signed-in tradesperson: listing is linked to their account.
vi.mock('../../../shared/stores/session.store', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../shared/stores/session.store')>()),
  useSession: () => ({ user: { id: 'user-1', name: 'Deshpande Electricals' } }),
}));

/** The expert form still asks for typed details. */
async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/Business name/i), 'Deshpande Electricals');
  await user.type(screen.getByLabelText(/Area you work from/i), 'Vidyanagar');
}

/** The business form is tapped, not typed. */
async function tap(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: /Plumbing/ }));
  await user.click(screen.getByRole('button', { name: 'Leak repair' }));
  await user.click(screen.getByRole('button', { name: 'Water tank' }));
  await user.selectOptions(await screen.findByLabelText('Area'), 'Vidyanagar');
  await user.click(screen.getByRole('button', { name: '5–10 yrs' }));
  await user.click(screen.getByRole('button', { name: '200–500' }));
}

describe('Listing your business', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('sends what the tradesperson tapped, and nothing they could lie about', async () => {
    // The failure this guards: a form that could claim a verified badge or a
    // rating nobody gave.
    const user = userEvent.setup();
    const { listProvider } = await import('../providers-search.api');
    vi.mocked(listProvider).mockResolvedValue({
      listingCode: 'SRV-2026-000001',
      businessName: 'Deshpande Electricals',
      city: 'Dharwad',
    } as never);

    render(
      <MemoryRouter>
        <ListYourBusinessPage />
      </MemoryRouter>,
    );
    await tap(user);
    await user.click(screen.getByRole('button', { name: /List my business/i }));

    await waitFor(() => expect(vi.mocked(listProvider)).toHaveBeenCalled());
    const body = vi.mocked(listProvider).mock.calls[0]?.[0] ?? {};
    expect(body).toMatchObject({
      businessName: 'Deshpande Electricals',
      category: 'plumbers',
      locality: 'Vidyanagar',
      about: 'Leak repair · Water tank',
      experienceYears: 5,
      projectsCompleted: 200,
    });
    expect('isVerified' in body).toBe(false);
    expect('ratingCount' in body).toBe(false);
    expect('listingCode' in body).toBe(false);
    expect(await screen.findByText('You’re listed!')).toBeInTheDocument();
  });

  it('will not submit until the work, services and area are chosen', async () => {
    const user = userEvent.setup();
    const { listProvider } = await import('../providers-search.api');

    render(
      <MemoryRouter>
        <ListYourBusinessPage />
      </MemoryRouter>,
    );
    await user.click(screen.getByRole('button', { name: /List my business/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/pick your work/i);
    expect(vi.mocked(listProvider)).not.toHaveBeenCalled();
  });

  it('says why a listing was refused rather than failing silently', async () => {
    const user = userEvent.setup();
    const { listProvider } = await import('../providers-search.api');
    vi.mocked(listProvider).mockRejectedValue(
      new Error('You already list a business in this trade (SRV-2026-000001)'),
    );

    render(
      <MemoryRouter>
        <ListYourBusinessPage />
      </MemoryRouter>,
    );
    await tap(user);
    await user.click(screen.getByRole('button', { name: /List my business/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /already list a business in this trade/i,
    );
  });

  it('offers verification as a separate step after listing, never as part of the form', async () => {
    const user = userEvent.setup();
    const { listProvider } = await import('../providers-search.api');
    vi.mocked(listProvider).mockResolvedValue({
      listingCode: 'SRV-2026-000001',
      businessName: 'Deshpande Electricals',
      city: 'Dharwad',
    } as never);

    render(
      <MemoryRouter>
        <ListYourBusinessPage />
      </MemoryRouter>,
    );
    expect(screen.queryByText(/verified/i)).not.toBeInTheDocument();
    await tap(user);
    await user.click(screen.getByRole('button', { name: /List my business/i }));

    expect(await screen.findByText('Get verified')).toBeInTheDocument();
  });
  it('creates the selected expert profile after listing the business, without self-verification', async () => {
    const user = userEvent.setup();
    const { listProvider } = await import('../providers-search.api');
    const { catalogue, mutateService } = await import('../services.api');
    vi.mocked(catalogue).mockResolvedValueOnce({
      categories: [
        { slug: 'expert_advisory', name: 'Expert advisory', group: 'Experts', isActive: true },
      ],
      services: [],
    });
    vi.mocked(listProvider).mockResolvedValue({
      id: '11111111-1111-4111-8111-111111111111',
      listingCode: 'EXPERT-NEW',
    } as never);
    render(
      <MemoryRouter initialEntries={['/services/list-your-business?category=expert_advisory']}>
        <ListYourBusinessPage />
      </MemoryRouter>,
    );
    await fill(user);
    await user.type(screen.getByLabelText('Professional headline'), 'Civil planning advice');
    await user.selectOptions(screen.getByLabelText('Professional title'), 'Civil Engineer');
    await user.click(screen.getByRole('button', { name: 'Create expert profile' }));
    await waitFor(() =>
      expect(mutateService).toHaveBeenCalledWith(
        '/professionals/11111111-1111-4111-8111-111111111111/profile',
        expect.objectContaining({
          isExpert: true,
          headline: 'Civil planning advice',
          expertTypes: ['Civil Engineer'],
          consultationModes: [],
        }),
        'PUT',
      ),
    );
    expect(vi.mocked(mutateService).mock.calls[0]?.[1]).not.toHaveProperty('isVerified');
  });
  it('keeps saved business fields locked and retries only the expert profile after a partial failure', async () => {
    const user = userEvent.setup();
    const { listProvider } = await import('../providers-search.api');
    const { catalogue, mutateService } = await import('../services.api');
    vi.mocked(catalogue).mockResolvedValueOnce({
      categories: [
        { slug: 'expert_advisory', name: 'Expert advisory', group: 'Experts', isActive: true },
      ],
      services: [],
    });
    vi.mocked(listProvider).mockResolvedValue({
      id: '11111111-1111-4111-8111-111111111111',
      listingCode: 'EXPERT-NEW',
    } as never);
    vi.mocked(mutateService)
      .mockRejectedValueOnce(new Error('Please retry the profile'))
      .mockResolvedValueOnce({ id: '11111111-1111-4111-8111-111111111111' });
    render(
      <MemoryRouter initialEntries={['/services/list-your-business?category=expert_advisory']}>
        <ListYourBusinessPage />
      </MemoryRouter>,
    );
    await fill(user);
    await user.type(screen.getByLabelText('Professional headline'), 'Civil planning advice');
    await user.click(screen.getByRole('button', { name: 'Create expert profile' }));
    expect(await screen.findByText('Please retry the profile')).toBeInTheDocument();
    expect(screen.getByLabelText(/Business name/)).toBeDisabled();
    expect(screen.getByText(/Business details are saved/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create expert profile' }));
    await waitFor(() => expect(mutateService).toHaveBeenCalledTimes(2));
    expect(listProvider).toHaveBeenCalledTimes(1);
  });
  it('resumes a saved business even when catalogue loading fails', async () => {
    const user = userEvent.setup();
    const { listProvider } = await import('../providers-search.api');
    const { catalogue, myBusinesses, mutateService } = await import('../services.api');
    vi.mocked(catalogue).mockRejectedValueOnce(new Error('Catalogue temporarily unavailable'));
    vi.mocked(myBusinesses).mockResolvedValueOnce([
      {
        id: '11111111-1111-4111-8111-111111111111',
        listingCode: 'EXPERT-RESUME',
        businessName: 'Saved Advisory',
        category: 'expert_advisory',
        city: 'Hubballi',
        locality: 'Vidyanagar',
        pincode: '580021',
        experienceYears: 5,
        projectsCompleted: 0,
        about: '',
      },
    ] as never);
    render(
      <MemoryRouter initialEntries={['/services/list-your-business?category=expert_advisory']}>
        <ListYourBusinessPage />
      </MemoryRouter>,
    );
    expect(await screen.findByDisplayValue('Saved Advisory')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Reload categories' })).toBeEnabled();
    await user.type(screen.getByLabelText('Professional headline'), 'Resumed civil planning');
    await user.click(screen.getByRole('button', { name: 'Create expert profile' }));
    await waitFor(() => expect(mutateService).toHaveBeenCalled());
    expect(listProvider).not.toHaveBeenCalled();
  });
});
