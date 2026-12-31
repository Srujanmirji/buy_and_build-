import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { ListYourBusinessPage } from '../routes/ListYourBusinessPage';
import { catalogue, mutateService, serviceCall } from '../services.api';
import { myBusinesses } from '../../../shared/api/businesses.api';
import { listDistrictAreas } from '../../../shared/api/geo.api';
import { listProvider } from '../providers-search.api';
import { setStoredPlace } from '../../../shared/stores/location.store';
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
  listDistrictAreas: vi.fn(async ({ district }: { district: string }) => ({
    district,
    areas: district === 'Hubballi' ? ['Vidyanagar', 'Unkal'] : ['Vidyanagar', 'Saptapur'],
  })),
}));
const provider = {
  id: '11111111-1111-4111-8111-111111111111',
  listingCode: 'SRV-NEW',
  businessName: 'Deshpande Plumbing Works',
  category: 'plumbers',
  city: 'Dharwad',
  locality: 'Saptapur',
  pincode: '580021',
  about: '',
  experienceYears: 5,
  projectsCompleted: 20,
  ratingCount: 0,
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
      initialEntries={[
        expert
          ? '/services/become-a-provider?category=expert_advisory'
          : '/services/become-a-provider',
      ]}
    >
      <ListYourBusinessPage />
    </MemoryRouter>,
  );
}
/** The form is there, but off, while the account is checked. */
const formOpen = () => waitFor(() => expect(screen.getByLabelText('Name')).toBeEnabled());
async function business(user: ReturnType<typeof userEvent.setup>, expert = false) {
  await formOpen();
  if (expert) await user.click(await screen.findByRole('button', { name: 'Expert consultants' }));
  await user.type(screen.getByLabelText('Name'), provider.businessName);
  if (!expert) {
    await user.click(screen.getByRole('button', { name: 'Construction workers' }));
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Plumber' })).toBeEnabled());
    await user.click(screen.getByRole('radio', { name: 'Plumber' }));
  } else {
    await user.click(screen.getByRole('checkbox', { name: 'Civil engineers' }));
    await user.click(screen.getByRole('checkbox', { name: 'Astrologers' }));
  }
}
async function area(user: ReturnType<typeof userEvent.setup>, locality = 'Saptapur') {
  await screen.findByRole('option', { name: locality });
  await user.selectOptions(screen.getByRole('combobox', { name: 'Area you work from' }), locality);
  await user.clear(screen.getByLabelText('Pincode'));
  await user.type(screen.getByLabelText('Pincode'), '580021');
}
async function details(user: ReturnType<typeof userEvent.setup>) {
  await user.selectOptions(screen.getByLabelText('Years of experience'), '5');
  await user.selectOptions(screen.getByLabelText('Projects completed'), '0');
  await user.click(screen.getByRole('checkbox', { name: 'Residential' }));
  await user.click(screen.getByRole('checkbox', { name: 'No formal qualification' }));
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Languages you speak' }),
    'Kannada',
  );
}
async function review(user: ReturnType<typeof userEvent.setup>) {
  expect(screen.getByRole('heading', { name: 'Review' })).toBeInTheDocument();
  await user.click(screen.getByRole('checkbox', { name: /I confirm these details/ }));
}
beforeEach(() => {
  vi.resetAllMocks();
  sessionStorage.clear();
  localStorage.clear();
  setStoredPlace({ pincode: '580001', district: 'Dharwad', state: 'Karnataka', isDeliverable: true });
  vi.mocked(useSession).mockReturnValue({
    user: { id: 'owner-one', name: 'Owner', phone: '+919800000001' },
    role: 'buyer',
  } as never);
  vi.mocked(catalogue).mockResolvedValue({ categories, services: [] });
  vi.mocked(myBusinesses).mockResolvedValue([]);
  vi.mocked(serviceCall).mockResolvedValue({ profile: null, portfolio: [] });
  vi.mocked(listProvider).mockResolvedValue(provider);
  vi.mocked(mutateService).mockResolvedValue({ id: provider.id });
});

// These tests fill the entire single-page form. Allow slower shared runners to
// finish the real interactions before cleanup starts the next account's test.
describe('Professional onboarding', { timeout: 15_000 }, () => {
  it('does not allow the preview URL to bypass sign-in in production', () => {
    vi.stubEnv('DEV', false);
    vi.mocked(useSession).mockReturnValue(null);
    try {
      render(
        <MemoryRouter initialEntries={['/services/become-a-provider?preview=1']}>
          <ListYourBusinessPage />
        </MemoryRouter>,
      );
      expect(screen.getByRole('link', { name: 'Sign in to continue' })).toBeInTheDocument();
      expect(screen.queryByTestId('list-business-form')).not.toBeInTheDocument();
      expect(screen.getByText('Grow your business with Buy N Build')).toBeInTheDocument();
      expect(document.title).toBe('List my business or service — Buy N Build');
      expect(document.body).not.toHaveTextContent('BuyNBuild');
    } finally {
      vi.unstubAllEnvs();
    }
  });
  it('starts with the city shown in the header, not its postal district', async () => {
    setStoredPlace({
      pincode: '201301', district: 'Gautam Buddha Nagar', city: 'Noida', state: 'Uttar Pradesh', isDeliverable: true,
    });
    mount();
    expect(await screen.findByLabelText('City')).toHaveValue('Noida');
    expect(await screen.findByRole('option', { name: 'Saptapur' })).toBeInTheDocument();
    expect(listDistrictAreas).toHaveBeenCalledWith(expect.objectContaining({ district: 'Gautam Buddha Nagar' }));
  });
  it('keeps nothing until the form is changed, so a later visit starts at the chosen place', async () => {
    const first = mount();
    expect(await screen.findByLabelText('City')).toHaveValue('Dharwad');
    first.unmount();

    setStoredPlace({ pincode: '201301', district: 'Noida', state: 'Uttar Pradesh', isDeliverable: true });
    const second = mount();
    expect(await screen.findByLabelText('City')).toHaveValue('Noida');
    await formOpen();
    await userEvent.type(screen.getByLabelText('Name'), 'Asha');
    second.unmount();

    mount();
    await waitFor(() => expect(screen.getByLabelText('Name')).toHaveValue('Asha'));
    expect(screen.getByText(/kept in this browser until you sign out/)).toBeInTheDocument();
  });
  it('opens an isolated local preview without signing in and cannot publish', async () => {
    vi.mocked(useSession).mockReturnValue(null);
    render(
      <MemoryRouter initialEntries={['/services/become-a-provider?preview=1']}>
        <ListYourBusinessPage />
      </MemoryRouter>,
    );
    expect(await screen.findByTestId('list-business-form')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Sign in to continue' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Publish service profile' })).toBeDisabled();
    expect(myBusinesses).not.toHaveBeenCalled();
    expect(listProvider).not.toHaveBeenCalled();
  });
  it('uses the account sign-in flow and preserves the return destination', async () => {
    vi.mocked(useSession).mockReturnValue(null);
    mount(true);
    expect(screen.getByRole('link', { name: 'Sign in to continue' })).toHaveAttribute(
      'href',
      '/auth?redirect=%2Fservices%2Fbecome-a-provider%3Fcategory%3Dexpert_advisory',
    );
    expect(screen.queryByTestId('list-business-form')).not.toBeInTheDocument();
    expect(myBusinesses).not.toHaveBeenCalled();
  });
  it('opens Expert Consultants in the unified form from an old expert registration link', async () => {
    mount(true);
    expect(await screen.findByRole('checkbox', { name: 'Civil engineers' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Expert consultants' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
  it('publishes a provider profile only after review and explicit confirmation', async () => {
    const user = userEvent.setup();
    mount();
    await business(user);
    expect(screen.getByRole('heading', { name: 'Service area' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Professional details' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Continue' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('City')).toHaveValue('Dharwad');
    expect(await screen.findByRole('option', { name: 'Saptapur' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Vidyanagar' })).not.toBeInTheDocument();
    await user.clear(screen.getByLabelText('City'));
    await user.type(screen.getByLabelText('City'), 'Hubli');
    await screen.findByRole('option', { name: 'Unkal' });
    expect(screen.queryByRole('option', { name: 'Saptapur' })).not.toBeInTheDocument();
    await area(user, 'Vidyanagar');
    await details(user);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Gender' }), 'non_binary');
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
        city: 'Hubli',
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
        gender: 'non_binary',
        consultationModes: [],
      }),
      'PUT',
    );
    expect(screen.getByRole('link', { name: 'Open my workspace' })).toHaveAttribute(
      'href',
      '/services/workspace',
    );
    expect(localStorage.getItem('buybuild-professional-draft:owner-one:provider')).toBeNull();
  });
  it('saves multiple expert roles and consultation modes using real profile fields', async () => {
    const user = userEvent.setup();
    vi.mocked(listProvider).mockResolvedValue({
      ...provider,
      category: 'expert_advisory',
    });
    mount();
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
        specializations: ['Astrologers', 'Residential'],
        headline: 'Civil engineers · Astrologers',
        consultationModes: ['video', 'chat'],
      }),
      'PUT',
    );
    expect(listProvider).toHaveBeenCalledWith(
      expect.objectContaining({ category: 'expert_advisory' }),
    );
  });
  it('validates the whole page before publishing, including name and pincode', async () => {
    const user = userEvent.setup();
    mount();
    await formOpen();
    await review(user);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Publish service profile' })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: 'Publish service profile' }));
    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0);
    await business(user);
    await screen.findByRole('option', { name: 'Saptapur' });
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Area you work from' }),
      'Saptapur',
    );
    await user.clear(screen.getByLabelText('Pincode'));
    await user.type(screen.getByLabelText('Pincode'), '123');
    expect(screen.getByRole('heading', { name: 'Service area' })).toBeInTheDocument();
    await review(user);
    await user.click(screen.getByRole('button', { name: 'Publish service profile' }));
    expect(screen.getByLabelText('Pincode')).toHaveAttribute('aria-invalid', 'true');
    expect(listProvider).not.toHaveBeenCalled();
  });
  it('restores a draft in the same account and keeps a different account isolated', async () => {
    const user = userEvent.setup();
    const first = mount();
    await formOpen();
    await user.type(screen.getByLabelText('Name'), 'Saved Draft');
    first.unmount();
    sessionStorage.clear(); // the tab closed
    const second = mount();
    expect(await screen.findByDisplayValue('Saved Draft')).toBeInTheDocument();
    second.unmount();
    vi.mocked(useSession).mockReturnValue({ user: { id: 'owner-two' }, role: 'buyer' } as never);
    mount();
    await screen.findByLabelText('Name');
    expect(screen.getByLabelText('Name')).toHaveValue('');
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
    vi.mocked(myBusinesses).mockResolvedValue([
      { ...provider, status: 'published', reviewerFeedback: null },
    ]);
    vi.mocked(catalogue).mockRejectedValue(new Error('Catalogue unavailable'));
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/services/list-your-business?category=plumbers']}>
        <ListYourBusinessPage />
      </MemoryRouter>,
    );
    await screen.findByRole('heading', { name: 'Professional details' });
    await waitFor(() => expect(screen.getByLabelText('Name')).toHaveValue(provider.businessName));
    // Its details stay locked; the rest of the form opens once its profile is in.
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Residential' })).toBeEnabled());
    expect(screen.getByLabelText('Years of experience')).toBeDisabled();
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Languages you speak' }),
      'Kannada',
    );
    await user.click(screen.getByRole('checkbox', { name: 'Residential' }));
    await user.click(screen.getByRole('checkbox', { name: 'No formal qualification' }));
    await review(user);
    await user.click(screen.getByRole('button', { name: 'Save professional profile' }));
    await screen.findByRole('heading', { name: 'Your service provider profile is ready' });
    expect(listProvider).not.toHaveBeenCalled();
  });
  it('moves focus to the next language, then the list, as languages are taken off', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/services/list-your-business']}>
        <ListYourBusinessPage />
      </MemoryRouter>,
    );
    await formOpen();
    const list = screen.getByRole('combobox', { name: 'Languages you speak' });
    await user.selectOptions(list, 'Hindi');
    await user.selectOptions(list, 'Kannada');
    const cross = (name: string) => screen.getByRole('button', { name: `Remove ${name}` });

    cross('Hindi').focus();
    await user.keyboard('{Enter}');
    expect(cross('Kannada')).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(cross('English')).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(list).toHaveFocus();
  });
  it('starts a new listing when the owner’s business in that trade was unlisted', async () => {
    vi.mocked(myBusinesses).mockResolvedValue([
      { ...provider, status: 'archived', reviewerFeedback: null },
    ]);
    render(
      <MemoryRouter initialEntries={['/services/list-your-business?category=plumbers']}>
        <ListYourBusinessPage />
      </MemoryRouter>,
    );
    await waitFor(() => expect(myBusinesses).toHaveBeenCalled());
    await screen.findByLabelText('Years of experience');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(serviceCall).not.toHaveBeenCalledWith(
      `/professionals/${provider.id}/settings`,
      expect.anything(),
    );
    expect(screen.getByLabelText('Years of experience')).toBeEnabled();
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
    await waitFor(() =>
      expect(screen.queryByText('Catalogue unavailable')).not.toBeInTheDocument(),
    );
    expect(screen.queryByText('Catalogue unavailable')).not.toBeInTheDocument();
    await business(user);
    expect(screen.getByRole('heading', { name: 'Service area' })).toBeInTheDocument();
  });
  it('registers exactly one main service without optional additional services', async () => {
    const user = userEvent.setup();
    mount();
    await business(user);
    expect(screen.queryByRole('group', { name: /Also do/ })).not.toBeInTheDocument();
    await area(user);
    await details(user);
    await review(user);
    await user.click(screen.getByRole('button', { name: 'Publish service profile' }));
    await screen.findByRole('heading', { name: 'Your service provider profile is ready' });
    expect(listProvider).toHaveBeenCalledWith(expect.objectContaining({ category: 'plumbers' }));
    expect(vi.mocked(listProvider).mock.calls[0][0].alsoCategories ?? []).toEqual([]);
  });
  it('allows area, projects and qualifications to be blank while requiring experience', async () => {
    const user = userEvent.setup();
    vi.mocked(listProvider).mockResolvedValue({ ...provider, locality: '', projectsCompleted: 0 });
    mount();
    await business(user);
    await review(user);
    await user.click(screen.getByRole('button', { name: 'Publish service profile' }));
    expect(screen.getByLabelText('Years of experience')).toHaveAttribute('aria-invalid', 'true');
    expect(listProvider).not.toHaveBeenCalled();
    await user.selectOptions(screen.getByLabelText('Years of experience'), '5');
    await review(user);
    await user.click(screen.getByRole('button', { name: 'Publish service profile' }));
    await screen.findByRole('heading', { name: 'Your service provider profile is ready' });
    const input = vi.mocked(listProvider).mock.calls[0][0];
    expect(input).not.toHaveProperty('locality');
    expect(input).not.toHaveProperty('projectsCompleted');
    expect(mutateService).toHaveBeenCalledWith(
      `/professionals/${provider.id}/profile`,
      expect.objectContaining({ credentials: '' }),
      'PUT',
    );
  });
  it('will not take a phone number in the business name', async () => {
    const user = userEvent.setup();
    mount();
    await formOpen();
    await user.type(screen.getByLabelText('Name'), 'Ravi Plumbing 98450 12345');
    await user.click(screen.getByRole('button', { name: 'Construction workers' }));
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Plumber' })).toBeEnabled());
    await user.click(screen.getByRole('radio', { name: 'Plumber' }));
    await review(user);
    await user.click(screen.getByRole('button', { name: 'Publish service profile' }));
    expect(screen.getByText(/Leave out phone numbers, emails and links/)).toBeInTheDocument();
  });
  it('offers the Sheet1 trades, holding back any the database cannot take yet', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByRole('button', { name: 'Construction workers' }));
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Plumber' })).toBeEnabled());
    expect(screen.getByRole('radio', { name: 'Mason' })).toBeEnabled();
    expect(screen.getByRole('radio', { name: /General labour/ })).toBeDisabled();
    await user.click(screen.getByRole('radio', { name: 'Plumber' }));
    expect(screen.queryByRole('radio', { name: 'Mason' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('City')).toBeEnabled();
  });
  it('does not bypass a failed account check and offers a retry', async () => {
    vi.mocked(myBusinesses)
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce([]);
    const user = userEvent.setup();
    mount();
    await screen.findByText(/We could not check your existing listings/);
    expect(screen.getByRole('button', { name: 'Publish service profile' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Retry account check' }));
    await waitFor(() =>
      expect(
        screen.queryByText(/We could not check your existing listings/),
      ).not.toBeInTheDocument(),
    );
  });
});
