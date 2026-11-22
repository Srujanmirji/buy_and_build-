import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { ListYourBusinessPage } from '../routes/ListYourBusinessPage';
import { catalogue, mutateService, serviceCall } from '../services.api';
import { myBusinesses } from '../../../shared/api/businesses.api';
import { listProvider } from '../providers-search.api';
import { useSession } from '../../../shared/stores/session.store';

vi.mock('../services.api', () => ({
  catalogue: vi.fn(),
  mutateService: vi.fn(),
  serviceCall: vi.fn(),
}));
vi.mock('../../../shared/api/businesses.api', () => ({ myBusinesses: vi.fn() }));
vi.mock('../providers-search.api', () => ({ listProvider: vi.fn() }));
vi.mock('../../../shared/stores/session.store', () => ({ useSession: vi.fn() }));
vi.mock('../../../shared/api/geo.api', () => ({
  listDistrictAreas: vi.fn(async () => ({ district: 'Dharwad', areas: ['Vidyanagar', 'Saptapur'] })),
}));
const provider = {
  id: '11111111-1111-4111-8111-111111111111',
  listingCode: 'SRV-NEW',
  businessName: 'Deshpande Plumbing Works',
  category: 'plumbers',
  city: 'Dharwad',
  locality: 'Vidyanagar',
  pincode: '580021',
  about: '',
  experienceYears: 5,
  projectsCompleted: 20,
  isVerified: false,
};
// What the live database has: Sheet1's plumbers and masons, not yet its general labour.
const categories = [
  { slug: 'plumbers', name: 'Plumbing', group: 'Repairs', isActive: true },
  { slug: 'masonry', name: 'Masonry', group: 'Construction', isActive: true },
  { slug: 'expert_advisory', name: 'Expert advisory', group: 'Experts', isActive: true },
];
function mount(expert = false) {
  return render(
    <MemoryRouter
      initialEntries={[expert ? '/services/become-an-expert' : '/services/become-a-provider']}
    >
      <ListYourBusinessPage initialExpert={expert} />
    </MemoryRouter>,
  );
}
const proceed = async (user: ReturnType<typeof userEvent.setup>) => {
  await waitFor(() => expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled());
  await user.click(screen.getByRole('button', { name: 'Continue' }));
};
async function business(user: ReturnType<typeof userEvent.setup>, expert = false) {
  await user.type(
    await screen.findByLabelText(expert ? /Professional or business name/ : /Business name/),
    provider.businessName,
  );
  if (!expert) {
    await waitFor(() => expect(screen.getByLabelText(/Service category/)).toBeEnabled());
    await user.selectOptions(screen.getByLabelText(/Service category/), 'construction_workers');
    await user.click(screen.getByRole('radio', { name: 'Plumber' }));
  } else {
    await user.click(screen.getByRole('checkbox', { name: 'Civil Engineers' }));
    await user.click(screen.getByRole('checkbox', { name: 'Astrologers' }));
  }
  await proceed(user);
}
async function area(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole('option', { name: 'Vidyanagar' });
  await user.selectOptions(screen.getByLabelText(/Area you work from/), 'Vidyanagar');
  await user.clear(screen.getByLabelText('Pincode'));
  await user.type(screen.getByLabelText('Pincode'), '580021');
  await proceed(user);
}
async function details(user: ReturnType<typeof userEvent.setup>) {
  await user.selectOptions(screen.getByLabelText('Years of experience'), '5');
  await user.click(screen.getByRole('checkbox', { name: 'Kannada' }));
  await proceed(user);
}
async function review(user: ReturnType<typeof userEvent.setup>) {
  expect(screen.getByRole('heading', { name: 'Review' })).toBeInTheDocument();
  await user.click(screen.getByRole('checkbox', { name: /I confirm these details/ }));
}
beforeEach(() => {
  vi.resetAllMocks();
  sessionStorage.clear();
  localStorage.clear();
  vi.mocked(useSession).mockReturnValue({
    user: { id: 'owner-one', name: 'Owner', phone: '+919800000001' },
    role: 'buyer',
  } as never);
  vi.mocked(catalogue).mockResolvedValue({ categories, services: [] });
  vi.mocked(myBusinesses).mockResolvedValue([]);
  vi.mocked(serviceCall).mockResolvedValue({ profile: null, portfolio: [] });
  vi.mocked(listProvider).mockResolvedValue(provider as never);
  vi.mocked(mutateService).mockResolvedValue({ id: provider.id });
});

describe('Professional onboarding', () => {
  it('uses the account sign-in flow and preserves the return destination', async () => {
    vi.mocked(useSession).mockReturnValue(null);
    mount(true);
    expect(screen.getByRole('link', { name: 'Sign in to continue' })).toHaveAttribute(
      'href',
      '/auth?redirect=%2Fservices%2Fbecome-an-expert',
    );
    expect(screen.queryByTestId('list-business-form')).not.toBeInTheDocument();
    expect(myBusinesses).not.toHaveBeenCalled();
  });
  it('publishes a provider profile only after review and explicit confirmation', async () => {
    const user = userEvent.setup();
    mount();
    await business(user);
    expect(screen.getByRole('heading', { name: 'Service area' })).toHaveFocus();
    await area(user);
    await details(user);
    expect(listProvider).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Publish service profile' })).toBeDisabled();
    expect(screen.getByText(/verified badge is a separate check/)).toBeInTheDocument();
    await review(user);
    await user.click(screen.getByRole('button', { name: 'Publish service profile' }));
    expect(
      await screen.findByRole('heading', { name: 'Your service provider profile is ready' }),
    ).toBeInTheDocument();
    expect(listProvider).toHaveBeenCalledWith(
      expect.objectContaining({
        category: 'plumbers',
        city: 'Dharwad',
        locality: 'Vidyanagar',
        experienceYears: 5,
      }),
    );
    expect(mutateService).toHaveBeenCalledWith(
      `/professionals/${provider.id}/profile`,
      expect.objectContaining({
        isExpert: false,
        headline: 'Plumber in Vidyanagar',
        expertTypes: [],
        languages: ['English', 'Kannada'],
        consultationModes: [],
      }),
      'PUT',
    );
    expect(screen.getByRole('link', { name: 'Open my workspace' })).toHaveAttribute(
      'href',
      '/services/workspace',
    );
    expect(sessionStorage.getItem('buybuild-professional-draft:owner-one:provider')).toBeNull();
  });
  it('saves multiple expert roles and consultation modes using real profile fields', async () => {
    const user = userEvent.setup();
    vi.mocked(listProvider).mockResolvedValue({
      ...provider,
      category: 'expert_advisory',
    } as never);
    mount(true);
    await business(user, true);
    await area(user);
    await details(user);
    await review(user);
    await user.click(screen.getByRole('button', { name: 'Publish expert profile' }));
    await screen.findByRole('heading', { name: 'Your expert profile is ready' });
    expect(mutateService).toHaveBeenCalledWith(
      `/professionals/${provider.id}/profile`,
      expect.objectContaining({
        isExpert: true,
        // A role in the API's list is an expert type; a Sheet1-only one, a specialization.
        expertTypes: ['Civil Engineer'],
        specializations: ['Astrologers'],
        headline: 'Civil Engineers · Astrologers',
        consultationModes: ['video', 'chat'],
      }),
      'PUT',
    );
    expect(listProvider).toHaveBeenCalledWith(
      expect.objectContaining({ category: 'expert_advisory' }),
    );
  });
  it('blocks invalid business and pincode values before advancing', async () => {
    const user = userEvent.setup();
    mount();
    await proceed(user);
    expect(screen.getByRole('heading', { name: 'Your business' })).toBeInTheDocument();
    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0);
    await business(user);
    await screen.findByRole('option', { name: 'Vidyanagar' });
    await user.selectOptions(screen.getByLabelText(/Area you work from/), 'Vidyanagar');
    await user.clear(screen.getByLabelText('Pincode'));
    await user.type(screen.getByLabelText('Pincode'), '123');
    await proceed(user);
    expect(screen.getByRole('heading', { name: 'Service area' })).toBeInTheDocument();
    expect(screen.getByLabelText('Pincode')).toHaveAttribute('aria-invalid', 'true');
    expect(listProvider).not.toHaveBeenCalled();
  });
  it('restores a draft in the same account and keeps a different account isolated', async () => {
    const user = userEvent.setup();
    const first = mount();
    await user.type(await screen.findByLabelText(/Business name/), 'Saved Draft');
    first.unmount();
    const second = mount();
    expect(await screen.findByDisplayValue('Saved Draft')).toBeInTheDocument();
    second.unmount();
    vi.mocked(useSession).mockReturnValue({ user: { id: 'owner-two' }, role: 'buyer' } as never);
    mount();
    await screen.findByLabelText(/Business name/);
    expect(screen.getByLabelText(/Business name/)).toHaveValue('');
  });
  it('retries a failed profile save without creating another business', async () => {
    vi.mocked(mutateService)
      .mockRejectedValueOnce(new Error('Profile temporarily unavailable'))
      .mockResolvedValueOnce({ id: provider.id });
    const user = userEvent.setup();
    mount();
    await business(user);
    await area(user);
    await details(user);
    await review(user);
    await user.click(screen.getByRole('button', { name: 'Publish service profile' }));
    expect(await screen.findByTestId('list-business-error')).toHaveTextContent(
      'Profile temporarily unavailable',
    );
    expect(screen.getByText(/Business details are saved/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save professional profile' }));
    await screen.findByRole('heading', { name: 'Your service provider profile is ready' });
    expect(listProvider).toHaveBeenCalledTimes(1);
    expect(mutateService).toHaveBeenCalledTimes(2);
  });
  it('resumes an existing business even if the catalogue is unavailable', async () => {
    vi.mocked(myBusinesses).mockResolvedValue([provider] as never);
    vi.mocked(catalogue).mockRejectedValue(new Error('Catalogue unavailable'));
    const user = userEvent.setup();
    render(
      <MemoryRouter
        initialEntries={['/services/list-your-business?category=plumbers']}
      >
        <ListYourBusinessPage />
      </MemoryRouter>,
    );
    await screen.findByRole('heading', { name: 'Professional details' });
    expect(screen.getByLabelText('Years of experience')).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: 'Kannada' }));
    await proceed(user);
    await review(user);
    await user.click(screen.getByRole('button', { name: 'Save professional profile' }));
    await screen.findByRole('heading', { name: 'Your service provider profile is ready' });
    expect(listProvider).not.toHaveBeenCalled();
  });
  it('keeps the catalogue retry usable when the trade list fails to load', async () => {
    vi.mocked(catalogue)
      .mockRejectedValueOnce(new Error('Catalogue unavailable'))
      .mockResolvedValueOnce({ categories, services: [] });
    const user = userEvent.setup();
    mount();
    const retry = await screen.findByRole('button', { name: 'Reload categories' });
    await waitFor(() => expect(retry).toBeEnabled());
    await user.click(retry);
    await waitFor(() => expect(screen.getByLabelText(/Service category/)).toBeEnabled());
    expect(screen.queryByText('Catalogue unavailable')).not.toBeInTheDocument();
    await business(user);
    expect(screen.getByRole('heading', { name: 'Service area' })).toBeInTheDocument();
  });
  it('files the listing under one main service and the other sub-services it also does', async () => {
    const user = userEvent.setup();
    mount();
    await user.type(await screen.findByLabelText(/Business name/), provider.businessName);
    await waitFor(() => expect(screen.getByLabelText(/Service category/)).toBeEnabled());
    await user.selectOptions(screen.getByLabelText(/Service category/), 'construction_workers');
    expect(screen.queryByRole('group', { name: /Also do/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Plumber' }));
    const also = screen.getByRole('group', { name: /Also do/ });
    // The main service is not offered again; a trade the database lacks cannot be ticked.
    expect(within(also).queryByRole('checkbox', { name: 'Plumber' })).not.toBeInTheDocument();
    expect(within(also).getByRole('checkbox', { name: /General Labour/ })).toBeDisabled();
    await user.click(within(also).getByRole('checkbox', { name: 'Mason' }));
    await proceed(user);
    await area(user);
    await details(user);
    expect(screen.getByText('Also: Mason')).toBeInTheDocument();
    await review(user);
    await user.click(screen.getByRole('button', { name: 'Publish service profile' }));
    await screen.findByRole('heading', { name: 'Your service provider profile is ready' });
    expect(listProvider).toHaveBeenCalledWith(
      expect.objectContaining({ category: 'plumbers', alsoCategories: ['masonry'] }),
    );
  });
  it('will not take a phone number in the business name', async () => {
    const user = userEvent.setup();
    mount();
    await user.type(await screen.findByLabelText(/Business name/), 'Ravi Plumbing 98450 12345');
    await waitFor(() => expect(screen.getByLabelText(/Service category/)).toBeEnabled());
    await user.selectOptions(screen.getByLabelText(/Service category/), 'construction_workers');
    await user.click(screen.getByRole('radio', { name: 'Plumber' }));
    await proceed(user);
    expect(screen.getByRole('heading', { name: 'Your business' })).toBeInTheDocument();
    expect(screen.getByText(/Leave out phone numbers, emails and links/)).toBeInTheDocument();
  });
  it('offers the Sheet1 trades, holding back any the database cannot take yet', async () => {
    const user = userEvent.setup();
    mount();
    await waitFor(() => expect(screen.getByLabelText(/Service category/)).toBeEnabled());
    await user.selectOptions(screen.getByLabelText(/Service category/), 'construction_workers');
    expect(screen.getByRole('radio', { name: 'Mason' })).toBeEnabled();
    // General labour is in Sheet1 but not in this database until migration 0054 runs.
    expect(screen.getByRole('radio', { name: /General Labour/ })).toBeDisabled();
    // No free-text boxes beyond the name: the rest of the form is picked.
    expect(screen.getAllByRole('textbox')).toHaveLength(1);
  });
  it('does not bypass a failed account check and offers a retry', async () => {
    vi.mocked(myBusinesses)
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce([]);
    const user = userEvent.setup();
    mount();
    await screen.findByText(/We could not check your existing listings/);
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Retry account check' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled());
  });
});
