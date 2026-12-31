import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Routes, Route } from 'react-router';
import { beforeEach, it, expect, vi } from 'vitest';
import type { ProfessionalDetail, ProfessionalSettings } from '@buybuild/contracts/types';
import ConsultationBookingPage from '../routes/ConsultationBookingPage';
import { ProfessionalProfileTabs } from '../components/ProfessionalProfileTabs';
import { ProfessionalEditor } from '../components/ProfessionalEditor';
import { serviceCall, mutateService, uploadPortfolioImage } from '../services.api';
import { ApiError } from '../../../shared/api/problem';
import { formatINR } from '@buybuild/utils/formatters';
vi.mock('../services.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services.api')>()),
  serviceCall: vi.fn(),
  mutateService: vi.fn(),
  uploadPortfolioImage: vi.fn(),
}));
const provider = {
  id: '11111111-1111-4111-8111-111111111111',
  listingCode: 'EXPERT-TEST',
  businessName: 'Local Consulting',
  category: 'expert_advisory',
  about: 'Local construction advice',
  locality: 'Vidyanagar',
  city: 'Hubballi',
  pincode: null,
  experienceYears: 3,
  projectsCompleted: 2,
  ratingCount: 0,
  averageRating: null,
  isVerified: false,
  publishedAt: null,
};
const profile = {
  providerId: provider.id,
  isExpert: true,
  headline: 'Civil planning consultations',
  expertTypes: ['Civil Engineer' as const],
  specializations: ['Residential'],
  languages: ['English'],
  consultationModes: ['video' as const, 'chat' as const],
  credentials: 'Civil engineering experience',
  isActive: true,
};
const slot = {
  id: '33333333-3333-4333-8333-333333333333',
  startsAt: new Date(Date.now() + 86400000).toISOString(),
  endsAt: new Date(Date.now() + 90000000).toISOString(),
  capacity: 1,
  reserved: 0,
};
const offer = {
  id: '22222222-2222-4222-8222-222222222222',
  providerId: provider.id,
  providerCode: provider.listingCode,
  providerName: provider.businessName,
  serviceId: 'expert_civil_engineer',
  title: 'Civil planning consultation',
  pricePaise: 50000,
  unit: 'session',
  inclusions: 'Discuss plans and site requirements',
  pincodes: ['580021'],
  isActive: true,
  slots: [slot],
};
const detail: ProfessionalDetail = {
  provider,
  profile,
  portfolio: [],
  offerings: [offer],
  reviews: [],
};
beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  vi.mocked(serviceCall).mockResolvedValue(detail);
  vi.mocked(mutateService).mockResolvedValue({ id: '44444444-4444-4444-8444-444444444444' });
});
it('books a remote consultation using real dates, times and notes without a physical address', async () => {
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={['/services/experts/EXPERT-TEST/book']}>
      <Routes>
        <Route path="/services/experts/:providerCode/book" element={<ConsultationBookingPage />} />
      </Routes>
    </MemoryRouter>,
  );
  const label = new Date(slot.startsAt).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  await user.click(await screen.findByRole('button', { name: label }));
  await user.click(
    screen.getByRole('radio', {
      name:
        new Date(slot.startsAt).toLocaleTimeString(undefined, {
          hour: '2-digit',
          minute: '2-digit',
        }) +
        ' – ' +
        new Date(slot.endsAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }),
    }),
  );
  await user.type(screen.getByLabelText('Additional notes (optional)'), 'Review a house extension');
  expect(screen.queryByRole('textbox', { name: 'Service address' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Next: review appointment' }));
  expect(mutateService).not.toHaveBeenCalled();
  expect(screen.getByText('Review your appointment')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Request consultation' }));
  expect(await screen.findByRole('status')).toHaveTextContent('Consultation requested');
  expect(mutateService).toHaveBeenCalledWith(
    '/consultations',
    expect.objectContaining({
      offeringId: offer.id,
      slotId: slot.id,
      mode: 'video',
      notes: 'Review a house extension',
      expectedPricePaise: offer.pricePaise,
      idempotencyKey: expect.any(String),
    }),
  );
});
it('a consultation refused because its fee changed states the new fee and shows it for review', async () => {
  vi.mocked(mutateService).mockRejectedValueOnce(new ApiError(409, 'Fee changed.'));
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={['/services/experts/EXPERT-TEST/book']}>
      <Routes>
        <Route path="/services/experts/:providerCode/book" element={<ConsultationBookingPage />} />
      </Routes>
    </MemoryRouter>,
  );
  await user.click(
    await screen.findByRole('button', {
      name: new Date(slot.startsAt).toLocaleDateString(undefined, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      }),
    }),
  );
  await user.click(screen.getByRole('radio'));
  await user.click(screen.getByRole('button', { name: 'Next: review appointment' }));
  vi.mocked(serviceCall).mockResolvedValue({
    ...detail,
    offerings: [{ ...offer, pricePaise: offer.pricePaise + 30000 }],
  });
  await user.click(screen.getByRole('button', { name: 'Request consultation' }));
  const alert = await screen.findByRole('alert');
  await waitFor(() => expect(alert).toHaveFocus());
  const before = formatINR(offer.pricePaise);
  const after = formatINR(offer.pricePaise + 30000);
  await waitFor(() =>
    expect(alert).toHaveTextContent(
      `This consultation now costs ${after}, not ${before}. Check the new fee and book again.`,
    ),
  );
  expect(screen.getByText('Review your appointment')).toBeInTheDocument();
  expect(screen.getAllByText(after).length).toBeGreaterThan(0);
});
it('says so when the current fee could not be loaded after a refused consultation', async () => {
  vi.mocked(mutateService).mockRejectedValueOnce(new ApiError(409, 'Fee changed.'));
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={['/services/experts/EXPERT-TEST/book']}>
      <Routes>
        <Route path="/services/experts/:providerCode/book" element={<ConsultationBookingPage />} />
      </Routes>
    </MemoryRouter>,
  );
  await user.click(
    await screen.findByRole('button', {
      name: new Date(slot.startsAt).toLocaleDateString(undefined, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      }),
    }),
  );
  await user.click(screen.getByRole('radio'));
  await user.click(screen.getByRole('button', { name: 'Next: review appointment' }));
  vi.mocked(serviceCall).mockRejectedValue(new Error('offline'));
  await user.click(screen.getByRole('button', { name: 'Request consultation' }));
  await waitFor(() =>
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Fee changed. We could not load the current fee; use Try again to reload.',
    ),
  );
});
it('a late fee refresh for an expert the customer has left does not replace the new expert', async () => {
  vi.mocked(mutateService).mockRejectedValueOnce(new ApiError(409, 'Fee changed.'));
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={['/services/experts/EXPERT-TEST/book']}>
      <Link to="/services/experts/EXPERT-OTHER/book">Other expert</Link>
      <Routes>
        <Route path="/services/experts/:providerCode/book" element={<ConsultationBookingPage />} />
      </Routes>
    </MemoryRouter>,
  );
  await user.click(
    await screen.findByRole('button', {
      name: new Date(slot.startsAt).toLocaleDateString(undefined, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      }),
    }),
  );
  await user.click(screen.getByRole('radio'));
  await user.click(screen.getByRole('button', { name: 'Next: review appointment' }));
  let late = (_: ProfessionalDetail) => {};
  vi.mocked(serviceCall).mockImplementation((path) =>
    path.includes('EXPERT-OTHER')
      ? Promise.resolve({
          ...detail,
          provider: { ...provider, businessName: 'Other Consulting' },
        })
      : new Promise((resolve) => (late = resolve as typeof late)),
  );
  await user.click(screen.getByRole('button', { name: 'Request consultation' }));
  await screen.findByRole('alert');
  await user.click(screen.getByRole('link', { name: 'Other expert' }));
  expect(await screen.findByRole('heading', { name: 'Other Consulting' })).toBeInTheDocument();
  late(detail);
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(screen.getByRole('heading', { name: 'Other Consulting' })).toBeInTheDocument();
});
it('uses the real profile services, portfolio and completed-job review empty states', async () => {
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <ProfessionalProfileTabs code="EXPERT-TEST" />
    </MemoryRouter>,
  );
  await user.click(await screen.findByRole('tab', { name: 'services' }));
  expect(screen.getByText('Civil planning consultation')).toBeInTheDocument();
  // The platform connects people: no fee and no booking, just a way to connect.
  expect(screen.getByText('Price agreed directly with the professional.')).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Book consultation' })).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Connect' })).toHaveAttribute(
    'href',
    '/services/experts/EXPERT-TEST#contact',
  );
  await user.click(screen.getByRole('tab', { name: 'portfolio' }));
  expect(screen.getByText('No portfolio projects added yet.')).toBeInTheDocument();
  await user.click(screen.getByRole('tab', { name: 'reviews' }));
  expect(screen.getByText('No completed-job reviews yet.')).toBeInTheDocument();
});
it('returns to appointment selection when refreshed availability removes a previously selected slot', async () => {
  vi.mocked(mutateService).mockRejectedValueOnce(
    new Error('Slot just filled. Refresh availability.'),
  );
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={['/services/experts/EXPERT-TEST/book']}>
      <Routes>
        <Route path="/services/experts/:providerCode/book" element={<ConsultationBookingPage />} />
      </Routes>
    </MemoryRouter>,
  );
  await user.click(
    await screen.findByRole('button', {
      name: new Date(slot.startsAt).toLocaleDateString(undefined, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      }),
    }),
  );
  await user.click(screen.getByRole('radio'));
  await user.click(screen.getByRole('button', { name: 'Next: review appointment' }));
  await user.click(screen.getByRole('button', { name: 'Request consultation' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Slot just filled');
  vi.mocked(serviceCall).mockResolvedValueOnce({ ...detail, offerings: [{ ...offer, slots: [] }] });
  await user.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('button', { name: 'Next: review appointment' })).toBeDisabled();
  expect(screen.queryByText('Review your appointment')).not.toBeInTheDocument();
  expect(mutateService).toHaveBeenCalledTimes(1);
});
it('loads an inactive profile through owner settings and preserves its selected expert types', async () => {
  const settings: ProfessionalSettings = {
    profile: { ...profile, isActive: false },
    portfolio: [],
  };
  vi.mocked(serviceCall).mockResolvedValue(settings);
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <ProfessionalEditor businesses={[provider]} />
    </MemoryRouter>,
  );
  await user.click(await screen.findByText('Expert profile'));
  await waitFor(() =>
    expect(serviceCall).toHaveBeenCalledWith(
      `/professionals/${provider.id}/settings`,
      expect.anything(),
    ),
  );
  expect(screen.getByRole('checkbox', { name: 'Civil Engineer' })).toBeChecked();
  expect(
    screen.getByRole('checkbox', { name: 'Profile available for discovery' }),
  ).not.toBeChecked();
});
it('uploads an expert portfolio image after creating its project', async () => {
  vi.mocked(serviceCall).mockResolvedValue({ profile: null, portfolio: [] });
  vi.mocked(uploadPortfolioImage).mockResolvedValue();
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <ProfessionalEditor businesses={[provider]} />
    </MemoryRouter>,
  );
  await user.click(await screen.findByText('Add a portfolio project'));
  await user.type(screen.getByRole('textbox', { name: 'Project title' }), 'House plan');
  await user.type(screen.getByRole('textbox', { name: 'Category' }), 'Residential');
  await user.type(screen.getByRole('textbox', { name: 'City' }), 'Hubballi');
  await user.type(
    screen.getByRole('textbox', { name: 'Description' }),
    'A residential concept design.',
  );
  const image = new File(['photo'], 'house.png', { type: 'image/png' });
  await user.upload(screen.getByLabelText(/Or upload a project image/), image);
  await user.click(screen.getByRole('button', { name: 'Add project' }));
  await waitFor(() =>
    expect(uploadPortfolioImage).toHaveBeenCalledWith(
      '44444444-4444-4444-8444-444444444444',
      image,
      expect.any(AbortSignal),
    ),
  );
});
it('keeps a portfolio project on screen with the reason when it cannot be saved', async () => {
  vi.mocked(serviceCall).mockResolvedValue({ profile: null, portfolio: [] });
  vi.mocked(mutateService).mockRejectedValue(new Error('Title already used'));
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <ProfessionalEditor businesses={[provider]} />
    </MemoryRouter>,
  );
  await user.click(await screen.findByText('Add a portfolio project'));
  await user.type(screen.getByRole('textbox', { name: 'Project title' }), 'House plan');
  await user.type(screen.getByRole('textbox', { name: 'Category' }), 'Residential');
  await user.type(
    screen.getByRole('textbox', { name: 'Description' }),
    'A residential concept design.',
  );
  await user.click(screen.getByRole('button', { name: 'Add project' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Title already used');
  expect(screen.getByRole('textbox', { name: 'Project title' })).toHaveValue('House plan');
});
it('asks before a portfolio project is removed for good', async () => {
  const project = {
    id: '44444444-4444-4444-8444-444444444444',
    title: 'House plan',
    category: 'Residential',
    year: 2025,
    city: 'Hubballi',
  };
  vi.mocked(serviceCall).mockResolvedValue({ profile: null, portfolio: [project as never] });
  const ask = vi.spyOn(window, 'confirm').mockReturnValue(false);
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <ProfessionalEditor businesses={[provider]} />
    </MemoryRouter>,
  );
  await user.click(await screen.findByRole('button', { name: 'Remove project' }));
  expect(ask).toHaveBeenCalledWith(expect.stringContaining('House plan'));
  expect(mutateService).not.toHaveBeenCalled();
  ask.mockReturnValue(true);
  await user.click(screen.getByRole('button', { name: 'Remove project' }));
  expect(mutateService).toHaveBeenCalledWith(`/portfolio/${project.id}`, null, 'DELETE');
  ask.mockRestore();
});
it('shows where the booking page sits under Services', async () => {
  render(
    <MemoryRouter initialEntries={['/services/experts/EXPERT-TEST/book']}>
      <Routes>
        <Route path="/services/experts/:providerCode/book" element={<ConsultationBookingPage />} />
      </Routes>
    </MemoryRouter>,
  );
  const trail = screen.getByRole('navigation', { name: 'Breadcrumb' });
  expect(await within(trail).findByRole('link', { name: 'Local Consulting' })).toHaveAttribute(
    'href',
    '/services/experts/EXPERT-TEST',
  );
  expect(within(trail).getByText('Book appointment')).toHaveAttribute('aria-current', 'page');
});
it('sends a failed project photo again from the message', async () => {
  vi.mocked(serviceCall).mockResolvedValue({ profile: null, portfolio: [] });
  vi.mocked(mutateService).mockResolvedValue({ id: '44444444-4444-4444-8444-444444444444' });
  vi.mocked(uploadPortfolioImage)
    .mockReset()
    .mockRejectedValueOnce(new Error('Upload failed.'))
    .mockResolvedValue();
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <ProfessionalEditor businesses={[provider]} />
    </MemoryRouter>,
  );
  await user.click(await screen.findByText('Add a portfolio project'));
  await user.type(screen.getByRole('textbox', { name: 'Project title' }), 'House plan');
  await user.type(screen.getByRole('textbox', { name: 'Category' }), 'Residential');
  await user.type(screen.getByRole('textbox', { name: 'City' }), 'Hubballi');
  await user.type(
    screen.getByRole('textbox', { name: 'Description' }),
    'A residential concept design.',
  );
  const image = new File(['photo'], 'house.png', { type: 'image/png' });
  await user.upload(screen.getByLabelText(/Or upload a project image/), image);
  await user.click(screen.getByRole('button', { name: 'Add project' }));
  await user.click(await screen.findByRole('button', { name: 'Try the photo again' }));
  await waitFor(() => expect(screen.getByText('Saved.')).toHaveFocus());
  expect(uploadPortfolioImage).toHaveBeenLastCalledWith(
    '44444444-4444-4444-8444-444444444444',
    image,
    expect.any(AbortSignal),
  );
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
it('keeps the failed photo offered after the profile is saved', async () => {
  vi.mocked(serviceCall).mockResolvedValue({ profile: null, portfolio: [] });
  vi.mocked(mutateService).mockResolvedValue({ id: '44444444-4444-4444-8444-444444444444' });
  vi.mocked(uploadPortfolioImage)
    .mockReset()
    .mockRejectedValueOnce(new Error('Upload failed.'))
    .mockResolvedValue();
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <ProfessionalEditor businesses={[provider]} />
    </MemoryRouter>,
  );
  await user.click(await screen.findByText('Add a portfolio project'));
  await user.type(screen.getByRole('textbox', { name: 'Project title' }), 'House plan');
  await user.type(screen.getByRole('textbox', { name: 'Category' }), 'Residential');
  await user.type(screen.getByRole('textbox', { name: 'City' }), 'Hubballi');
  await user.type(
    screen.getByRole('textbox', { name: 'Description' }),
    'A residential concept design.',
  );
  const image = new File(['photo'], 'house.png', { type: 'image/png' });
  await user.upload(screen.getByLabelText(/Or upload a project image/), image);
  await user.click(screen.getByRole('button', { name: 'Add project' }));
  await screen.findByRole('button', { name: 'Try the photo again' });
  await user.click(screen.getByText('Expert profile'));
  await user.type(screen.getByRole('textbox', { name: 'Professional headline' }), 'Site planner');
  await user.click(screen.getByRole('button', { name: 'Save professional profile' }));
  expect(await screen.findByText('Saved.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Try the photo again' })).toBeInTheDocument();
  expect(screen.getByRole('alert')).toHaveTextContent('Upload failed.');
});
it('takes another photo for a saved project when one is refused', async () => {
  vi.mocked(serviceCall).mockResolvedValue({ profile: null, portfolio: [] });
  vi.mocked(mutateService).mockResolvedValue({ id: '44444444-4444-4444-8444-444444444444' });
  vi.mocked(uploadPortfolioImage)
    .mockReset()
    .mockRejectedValueOnce(new ApiError(400, 'That photo could not be read.'))
    .mockResolvedValue();
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <ProfessionalEditor businesses={[provider]} />
    </MemoryRouter>,
  );
  await user.click(await screen.findByText('Add a portfolio project'));
  await user.type(screen.getByRole('textbox', { name: 'Project title' }), 'House plan');
  await user.type(screen.getByRole('textbox', { name: 'Category' }), 'Residential');
  await user.type(screen.getByRole('textbox', { name: 'City' }), 'Hubballi');
  await user.type(
    screen.getByRole('textbox', { name: 'Description' }),
    'A residential concept design.',
  );
  const image = new File(['photo'], 'house.png', { type: 'image/png' });
  await user.upload(screen.getByLabelText(/Or upload a project image/), image);
  await user.click(screen.getByRole('button', { name: 'Add project' }));
  const other = new File(['other'], 'other.jpg', { type: 'image/jpeg' });
  const picker = await screen.findByLabelText(/Choose another photo/);
  expect(screen.queryByRole('button', { name: 'Try the photo again' })).not.toBeInTheDocument();
  await user.upload(picker, other);
  expect(await screen.findByText('Saved.')).toBeInTheDocument();
  expect(uploadPortfolioImage).toHaveBeenLastCalledWith(
    '44444444-4444-4444-8444-444444444444',
    other,
    expect.any(AbortSignal),
  );
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
it('cancels a project photo on its way and offers to send it again', async () => {
  vi.mocked(serviceCall).mockResolvedValue({ profile: null, portfolio: [] });
  vi.mocked(mutateService).mockResolvedValue({ id: '44444444-4444-4444-8444-444444444444' });
  vi.mocked(uploadPortfolioImage)
    .mockReset()
    .mockImplementationOnce(
      (_id, _file, signal) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
        }),
    );
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <ProfessionalEditor businesses={[provider]} />
    </MemoryRouter>,
  );
  await user.click(await screen.findByText('Add a portfolio project'));
  await user.type(screen.getByRole('textbox', { name: 'Project title' }), 'House plan');
  await user.type(screen.getByRole('textbox', { name: 'Category' }), 'Residential');
  await user.type(screen.getByRole('textbox', { name: 'City' }), 'Hubballi');
  await user.type(
    screen.getByRole('textbox', { name: 'Description' }),
    'A residential concept design.',
  );
  const image = new File(['photo'], 'house.png', { type: 'image/png' });
  await user.upload(screen.getByLabelText(/Or upload a project image/), image);
  await user.click(screen.getByRole('button', { name: 'Add project' }));
  await user.click(await screen.findByRole('button', { name: 'Cancel upload' }));

  const said = await screen.findByRole('alert', {}, { timeout: 4000 });
  expect(said).toHaveTextContent('Your project was saved without its photo. Upload cancelled.');
  await waitFor(() => expect(said).toHaveFocus());
  expect(screen.getByRole('button', { name: 'Try the photo again' })).toBeInTheDocument();
});
it('says a cancelled project photo that was stored anyway was sent', async () => {
  const id = '44444444-4444-4444-8444-444444444444';
  const stored = { id, title: 'House plan', imageUrl: `/v1/services/portfolio/${id}/image/a.png` };
  vi.mocked(serviceCall)
    .mockResolvedValueOnce({ profile: null, portfolio: [] })
    .mockResolvedValue({ profile: null, portfolio: [stored as never] });
  vi.mocked(mutateService).mockResolvedValue({ id: '44444444-4444-4444-8444-444444444444' });
  vi.mocked(uploadPortfolioImage)
    .mockReset()
    .mockImplementationOnce(
      (_id, _file, signal) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
        }),
    );
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <ProfessionalEditor businesses={[provider]} />
    </MemoryRouter>,
  );
  await user.click(await screen.findByText('Add a portfolio project'));
  await user.type(screen.getByRole('textbox', { name: 'Project title' }), 'House plan');
  await user.type(screen.getByRole('textbox', { name: 'Category' }), 'Residential');
  await user.type(screen.getByRole('textbox', { name: 'City' }), 'Hubballi');
  await user.type(
    screen.getByRole('textbox', { name: 'Description' }),
    'A residential concept design.',
  );
  const image = new File(['photo'], 'house.png', { type: 'image/png' });
  await user.upload(screen.getByLabelText(/Or upload a project image/), image);
  await user.click(screen.getByRole('button', { name: 'Add project' }));
  await user.click(await screen.findByRole('button', { name: 'Cancel upload' }));

  const said = await screen.findByText(/The photo was already sent/);
  await waitFor(() => expect(said).toHaveFocus());
  expect(screen.queryByRole('button', { name: 'Try the photo again' })).not.toBeInTheDocument();
});
