import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, it, expect, vi } from 'vitest';
import ServiceRequestPage from '../routes/ServiceRequestPage';
import ServiceWorkspacePage from '../routes/ServiceWorkspacePage';
import { catalogue, serviceOfferings, mutateService, workspace } from '../services.api';
import { myBusinesses } from '../../../shared/api/businesses.api';
import { findProvider, searchProviders } from '../providers-search.api';
vi.mock('../services.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services.api')>()),
  catalogue: vi.fn(),
  serviceOfferings: vi.fn(),
  mutateService: vi.fn(),
  workspace: vi.fn(),
}));
vi.mock('../../../shared/api/businesses.api', () => ({ myBusinesses: vi.fn() }));
vi.mock('../providers-search.api', () => ({ searchProviders: vi.fn(), findProvider: vi.fn() }));
const cat = {
  categories: [{ slug: 'plumbers', name: 'Plumbing', group: 'Repairs', isActive: true }],
  services: [
    {
      id: 'plumbers',
      category: 'plumbers',
      name: 'Plumbing',
      mode: 'quote' as const,
      niche: 'repair' as const,
      description: 'Repair your plumbing',
      isActive: true,
    },
  ],
};
const provider = {
  id: '11111111-1111-4111-8111-111111111111',
  listingCode: 'SRV-TEST',
  businessName: 'Local Plumbing',
  category: 'plumbers',
  about: '',
  locality: 'Vidyanagar',
  city: 'Hubballi',
  pincode: null,
  experienceYears: 2,
  projectsCompleted: 1,
  ratingCount: 0,
  averageRating: null,
  isVerified: false,
  publishedAt: null,
};
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(catalogue).mockResolvedValue(cat);
  vi.mocked(searchProviders).mockResolvedValue({ items: [provider], total: 1 });
  vi.mocked(serviceOfferings).mockResolvedValue([]);
  vi.mocked(mutateService).mockResolvedValue({ id: '22222222-2222-4222-8222-222222222222' });
  vi.mocked(myBusinesses).mockResolvedValue([]);
  vi.mocked(workspace).mockResolvedValue({ requests: [], jobs: [], offerings: [] });
});
describe('service customer journeys', () => {
  it('sends the selected providers and private brief then links to the workspace', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/services/request?service=plumbers']}>
        <ServiceRequestPage />
      </MemoryRouter>,
    );
    await user.click(await screen.findByRole('checkbox'));
    await user.type(
      screen.getByRole('textbox', { name: 'Describe the work' }),
      'Repair the leaking kitchen tap',
    );
    await user.clear(screen.getByRole('textbox', { name: 'Service pincode' }));
    await user.type(screen.getByRole('textbox', { name: 'Service pincode' }), '580021');
    await user.type(
      screen.getByRole('textbox', { name: 'Service address' }),
      'House 12, test street',
    );
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Request sent');
    expect(mutateService).toHaveBeenCalledWith(
      '/requests',
      expect.objectContaining({
        serviceId: 'plumbers',
        providerCodes: ['SRV-TEST'],
        brief: 'Repair the leaking kitchen tap',
        address: 'House 12, test street',
      }),
    );
    expect(screen.getByRole('link', { name: 'View requests and bookings →' })).toHaveAttribute(
      'href',
      '/services/workspace',
    );
  });
  it('keeps an unsuccessful request editable and displays the API error', async () => {
    vi.mocked(mutateService).mockRejectedValue(new Error('Provider unavailable'));
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/services/request?service=plumbers']}>
        <ServiceRequestPage />
      </MemoryRouter>,
    );
    await user.click(await screen.findByRole('checkbox'));
    await user.type(
      screen.getByRole('textbox', { name: 'Describe the work' }),
      'Repair the leaking kitchen tap',
    );
    await user.type(
      screen.getByRole('textbox', { name: 'Service address' }),
      'House 12, test street',
    );
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Provider unavailable');
    expect(screen.getByRole('textbox', { name: 'Describe the work' })).toHaveValue(
      'Repair the leaking kitchen tap',
    );
  });
  it('has honest empty and retry states in the signed-in workspace', async () => {
    vi.mocked(workspace).mockRejectedValueOnce(new Error('Network unavailable'));
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ServiceWorkspacePage />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('Network unavailable');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(workspace).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('No service requests yet.')).toBeInTheDocument();
  });
});

it('keeps a profile-selected provider while changing to a compatible subservice', async () => {
  vi.mocked(findProvider).mockResolvedValue(provider);
  vi.mocked(catalogue).mockResolvedValue({
    ...cat,
    services: [...cat.services, { ...cat.services[0]!, id: 'tap_repair', name: 'Tap repair' }],
  });
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={['/services/request?service=plumbers&provider=SRV-TEST']}>
      <ServiceRequestPage />
    </MemoryRouter>,
  );
  expect(await screen.findByRole('checkbox')).toBeChecked();
  await user.selectOptions(screen.getByRole('combobox', { name: 'Service' }), 'tap_repair');
  await waitFor(() => expect(serviceOfferings).toHaveBeenLastCalledWith('tap_repair', 'SRV-TEST'));
  expect(await screen.findByRole('checkbox')).toBeChecked();
});

it('books a real provider slot with quantity and an idempotency key, leaving the total to the server', async () => {
  const offering = {
    id: '33333333-3333-4333-8333-333333333333',
    providerId: provider.id,
    providerCode: provider.listingCode,
    providerName: provider.businessName,
    serviceId: 'plumbers',
    title: 'Tap inspection',
    pricePaise: 15000,
    unit: 'visit',
    inclusions: 'Inspect the leaking tap',
    pincodes: ['580021'],
    isActive: true,
    slots: [
      {
        id: '44444444-4444-4444-8444-444444444444',
        startsAt: new Date(Date.now() + 86400000).toISOString(),
        endsAt: new Date(Date.now() + 90000000).toISOString(),
        capacity: 1,
        reserved: 0,
      },
    ],
  };
  vi.mocked(serviceOfferings).mockResolvedValue([offering]);
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={['/services/request?service=plumbers']}>
      <ServiceRequestPage />
    </MemoryRouter>,
  );
  await user.click(await screen.findByRole('button', { name: 'Book a package' }));
  await user.selectOptions(screen.getByRole('combobox', { name: 'Provider package' }), offering.id);
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Appointment' }),
    offering.slots[0]!.id,
  );
  await user.clear(screen.getByRole('spinbutton', { name: 'Units' }));
  await user.type(screen.getByRole('spinbutton', { name: 'Units' }), '2');
  await user.clear(screen.getByRole('textbox', { name: 'Service pincode' }));
  await user.type(screen.getByRole('textbox', { name: 'Service pincode' }), '580021');
  await user.type(
    screen.getByRole('textbox', { name: 'Service address' }),
    'Test fixture house 12',
  );
  await user.click(screen.getByRole('button', { name: 'Request booking' }));
  expect(await screen.findByRole('status')).toHaveTextContent('Booking requested');
  expect(mutateService).toHaveBeenCalledWith(
    '/bookings',
    expect.objectContaining({
      offeringId: offering.id,
      slotId: offering.slots[0]!.id,
      quantity: 2,
      idempotencyKey: expect.any(String),
    }),
  );
  expect(mutateService).not.toHaveBeenCalledWith(
    '/bookings',
    expect.objectContaining({ pricePaise: expect.anything() }),
  );
});
