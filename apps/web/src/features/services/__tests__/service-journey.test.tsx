import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, it, expect, vi } from 'vitest';
import ServiceRequestPage from '../routes/ServiceRequestPage';
import ServiceWorkspacePage from '../routes/ServiceWorkspacePage';
import { catalogue, serviceOfferings, mutateService, workspace } from '../services.api';
import { myBusinesses } from '../../../shared/api/businesses.api';
import { findProvider, searchProviders } from '../providers-search.api';
import { ApiError } from '../../../shared/api/problem';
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
  sessionStorage.clear();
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
  it('keeps what was typed through a refused send and a return to the page', async () => {
    vi.mocked(mutateService).mockRejectedValue(new Error('Provider unavailable'));
    const user = userEvent.setup();
    const page = () => (
      <MemoryRouter initialEntries={['/services/request?service=plumbers']}>
        <ServiceRequestPage />
      </MemoryRouter>
    );
    const brief = () => screen.getByRole('textbox', { name: 'Describe the work' });
    const first = render(page());
    await user.click(await screen.findByRole('checkbox'));
    await user.type(brief(), 'Repair the leaking kitchen tap');
    await user.type(screen.getByRole('textbox', { name: 'Service address' }), 'House 12');
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    await screen.findByRole('alert');
    // The reason sits with the form, and nothing there reloads it away.
    expect(screen.getByRole('button', { name: 'Send request' }).closest('form')).toContainElement(
      screen.getByRole('alert'),
    );
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
    first.unmount();
    render(page());
    await screen.findByRole('checkbox');
    expect(brief()).toHaveValue('Repair the leaking kitchen tap');
    expect(screen.getByRole('textbox', { name: 'Service address' })).toHaveValue('House 12');
  });
  it('keeps the description through a look at the packages and a return to the page', async () => {
    const user = userEvent.setup();
    const page = () => (
      <MemoryRouter initialEntries={['/services/request?service=plumbers']}>
        <ServiceRequestPage />
      </MemoryRouter>
    );
    const brief = () => screen.getByRole('textbox', { name: 'Describe the work' });
    const address = () => screen.getByRole('textbox', { name: 'Service address' });
    const first = render(page());
    await screen.findByRole('checkbox');
    await user.type(brief(), 'Repair the leaking kitchen tap');
    await user.click(screen.getByRole('button', { name: 'Book a package' }));
    await user.type(address(), 'House 12');
    await user.click(screen.getByRole('button', { name: 'Request quotes' }));
    expect(brief()).toHaveValue('Repair the leaking kitchen tap');
    expect(address()).toHaveValue('House 12');
    first.unmount();
    render(page());
    await screen.findByRole('checkbox');
    expect(brief()).toHaveValue('Repair the leaking kitchen tap');
  });
  it('keeps only what was changed, so an untouched pincode follows the chosen place', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/services/request?service=plumbers']}>
        <ServiceRequestPage />
      </MemoryRouter>,
    );
    await screen.findByRole('checkbox');
    const brief = screen.getByRole('textbox', { name: 'Describe the work' });
    const kept = () => JSON.parse(sessionStorage.getItem('bnb:draft:request:') ?? '{}') as object;
    await user.type(brief, 'Repair the tap');
    expect(kept()).toEqual({ brief: 'Repair the tap' });
    // Rubbed out again: it must not come back.
    await user.clear(brief);
    expect(kept()).toEqual({});
  });
  it('says a file is uploading, then empties the box after it fails', async () => {
    const request = {
      id: '77777777-7777-4777-8777-777777777777',
      serviceName: 'Plumbing',
      status: 'open' as const,
      viewerRole: 'customer' as const,
      pincode: '580021',
      brief: 'Repair the tap',
      address: 'House 12',
      preferredDate: null,
      recipients: [{ id: provider.id, name: 'Local Plumbing' }],
      attachments: [],
      quotes: [],
      messages: [],
    };
    vi.mocked(workspace).mockResolvedValue({
      requests: [request as never],
      jobs: [],
      offerings: [],
    });
    let fail: () => void = () => undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise((_, reject) => (fail = () => reject(new Error('offline'))))),
    );
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ServiceWorkspacePage />
      </MemoryRouter>,
    );
    const box = await screen.findByLabelText(/Attach a brief\/photo/);
    await user.upload(box, new File(['a'], 'a.pdf', { type: 'application/pdf' }));
    expect(screen.getByText('Uploading…')).toHaveAttribute('role', 'status');
    fail();
    expect(await screen.findByRole('alert')).toHaveTextContent('No answer came back');
    expect(box).toHaveValue('');
    expect(screen.queryByText('Uploading…')).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });
  it('says beside a button that cannot be pressed what is still needed', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/services/request?service=plumbers']}>
        <ServiceRequestPage />
      </MemoryRouter>,
    );
    const provider = await screen.findByRole('checkbox');
    const send = screen.getByRole('button', { name: 'Send request' });
    expect(send).toBeDisabled();
    expect(send).toHaveAccessibleDescription('Choose at least one provider to send your request.');
    await user.click(provider);
    expect(send).not.toHaveAccessibleDescription();
  });
  it('says beside the file that it is too large, before anything is sent', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/services/request?service=plumbers']}>
        <ServiceRequestPage />
      </MemoryRouter>,
    );
    await user.click(await screen.findByRole('checkbox'));
    await user.type(screen.getByRole('textbox', { name: 'Describe the work' }), 'Fix the tap now');
    await user.type(screen.getByRole('textbox', { name: 'Service address' }), 'House 12');
    await user.type(screen.getByRole('textbox', { name: 'Service pincode' }), '580021');
    const file = new File([new Uint8Array(8 * 1024 * 1024 + 1)], 'big.pdf', {
      type: 'application/pdf',
    });
    const box = screen.getByLabelText(/Optional photo or brief/);
    await user.upload(box, file);
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('over 8 MB');
    expect(box).toHaveAccessibleDescription(/over 8 MB/);
    expect(mutateService).not.toHaveBeenCalled();
  });
  it('sends a second try with the first try’s key, so a saved request is not repeated', async () => {
    vi.mocked(mutateService).mockRejectedValueOnce(new TypeError('Failed to fetch'));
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
    await screen.findByRole('alert');
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Request sent');

    const sent = vi
      .mocked(mutateService)
      .mock.calls.map(([, body]) => (body as { idempotencyKey?: string }).idempotencyKey);
    expect(sent).toHaveLength(2);
    expect(sent[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(sent[1]).toBe(sent[0]);
  });
  it.each([
    {
      when: 'the connection drops during its attachment',
      answer: () => Promise.reject(new TypeError('Failed to fetch')),
      says: 'Your request was saved. The attachment could not upload.',
    },
    {
      when: 'its attachment is refused, and why',
      answer: () =>
        Promise.resolve(
          Response.json(
            {
              type: 'about:blank',
              title: 'Bad Request',
              status: 400,
              code: 'IMAGE_UNREADABLE',
              detail: 'That photo could not be read. Try another one.',
              requestId: 'test',
            },
            { status: 400 },
          ),
        ),
      says: 'Your request was saved. That photo could not be read. Try another one.',
    },
  ])('says the request was saved when $when', async ({ answer, says }) => {
    const upload = vi.spyOn(globalThis, 'fetch').mockImplementation(answer);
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
    // jsdom's FormData does not see a file chosen through user-event.
    const file = new File(['tap'], 'tap.jpg', { type: 'image/jpeg' });
    const get = FormData.prototype.get;
    const form = vi.spyOn(FormData.prototype, 'get').mockImplementation(function (
      this: FormData,
      name: string,
    ) {
      return name === 'attachment' ? file : get.call(this, name);
    });
    await user.click(screen.getByRole('button', { name: 'Send request' }));

    expect(await screen.findByRole('status')).toHaveTextContent(says);
    expect(upload).toHaveBeenCalledWith(
      '/v1/services/requests/22222222-2222-4222-8222-222222222222/attachment',
      expect.objectContaining({ method: 'PUT' }),
    );
    // No form left to send the same request again.
    expect(screen.queryByRole('button', { name: 'Send request' })).not.toBeInTheDocument();
    expect(mutateService).toHaveBeenCalledTimes(1);
    upload.mockRestore();
    form.mockRestore();
  });
  it('cancels the file of a sent request and says the request was saved', async () => {
    const upload = vi.spyOn(globalThis, 'fetch').mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('Aborted', 'AbortError')),
          );
        }),
    );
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
    const file = new File(['tap'], 'tap.jpg', { type: 'image/jpeg' });
    const get = FormData.prototype.get;
    const form = vi.spyOn(FormData.prototype, 'get').mockImplementation(function (
      this: FormData,
      name: string,
    ) {
      return name === 'attachment' ? file : get.call(this, name);
    });
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    await user.click(await screen.findByRole('button', { name: 'Cancel upload' }));

    const said = await screen.findByText(
      'Your request was saved. Upload cancelled. You can add a file from My requests.',
      {},
      { timeout: 4000 },
    );
    // React runs the effect that moves the focus in a task after the one that shows the text.
    await waitFor(() => expect(said).toHaveFocus());
    expect(mutateService).toHaveBeenCalledTimes(1);
    upload.mockRestore();
    form.mockRestore();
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
  it('offers to edit packages only of the owner’s businesses still listed', async () => {
    const pkg = (id: string, providerId: string, title: string) => ({
      id,
      providerId,
      providerCode: 'SRV-TEST',
      providerName: 'Local Plumbing',
      serviceId: 'plumbers',
      title,
      pricePaise: 15000,
      unit: 'visit',
      inclusions: 'Inspect the leaking tap',
      pincodes: ['580021'],
      isActive: true,
      slots: [],
    });
    const unlisted = '55555555-5555-4555-8555-555555555555';
    vi.mocked(myBusinesses).mockResolvedValue([
      { ...provider, status: 'published', reviewerFeedback: null },
      { ...provider, id: unlisted, status: 'archived', reviewerFeedback: null },
    ] as never);
    vi.mocked(workspace).mockResolvedValue({
      requests: [],
      jobs: [],
      offerings: [
        pkg('66666666-6666-4666-8666-666666666666', provider.id, 'Tap inspection'),
        pkg('77777777-7777-4777-8777-777777777777', unlisted, 'Old drain clean'),
      ],
    });
    render(
      <MemoryRouter>
        <ServiceWorkspacePage />
      </MemoryRouter>,
    );
    const listed = (await screen.findByText(/^Tap inspection/)).closest('article')!;
    const gone = screen.getByText(/^Old drain clean/).closest('article')!;
    expect(within(listed).getByText('Edit package')).toBeInTheDocument();
    expect(within(gone).queryByText('Edit package')).not.toBeInTheDocument();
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

const bookablePackage = () => {
  return {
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
};
const requestBooking = async (
  offering: ReturnType<typeof bookablePackage>,
  beforeBooking = () => {},
) => {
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
  beforeBooking();
  await user.click(screen.getByRole('button', { name: 'Request booking' }));
};

it('books a real provider slot with quantity and an idempotency key, leaving the total to the server', async () => {
  const offering = bookablePackage();
  await requestBooking(offering);
  expect(await screen.findByRole('status')).toHaveTextContent('Booking requested');
  expect(mutateService).toHaveBeenCalledWith(
    '/bookings',
    expect.objectContaining({
      offeringId: offering.id,
      slotId: offering.slots[0]!.id,
      quantity: 2,
      expectedPricePaise: 15000,
      idempotencyKey: expect.any(String),
    }),
  );
  expect(mutateService).not.toHaveBeenCalledWith(
    '/bookings',
    expect.objectContaining({ pricePaise: expect.anything() }),
  );
});

it('a booking refused because the package was repriced shows the error and the current packages', async () => {
  const offering = bookablePackage();
  vi.mocked(mutateService).mockRejectedValueOnce(
    new ApiError(409, 'This package’s price has changed. Check the new price and book again.'),
  );
  await requestBooking(offering, () =>
    vi.mocked(serviceOfferings).mockResolvedValue([{ ...offering, pricePaise: 18000 }]),
  );
  const alert = await screen.findByRole('alert');
  await waitFor(() => expect(alert).toHaveFocus());
  await waitFor(() =>
    expect(alert).toHaveTextContent(
      'This package now costs ₹180 per visit, not ₹150. Check the new total and book again.',
    ),
  );
  expect(screen.getByText(/Package total/)).toHaveTextContent('₹360');
});

it('says so when the current price could not be loaded after a refused booking', async () => {
  const offering = bookablePackage();
  vi.mocked(mutateService).mockRejectedValueOnce(new ApiError(409, 'Price changed.'));
  await requestBooking(offering, () =>
    vi.mocked(serviceOfferings).mockRejectedValue(new Error('offline')),
  );
  await waitFor(() =>
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Price changed. We could not load the current price; use Try again to reload.',
    ),
  );
});

it('a late package refresh for a service the customer has left does not replace its packages', async () => {
  vi.mocked(catalogue).mockResolvedValue({
    ...cat,
    services: [...cat.services, { ...cat.services[0]!, id: 'tap_repair', name: 'Tap repair' }],
  });
  const offering = bookablePackage();
  let late = (_: (typeof offering)[]) => {};
  vi.mocked(mutateService).mockRejectedValueOnce(new ApiError(409, 'Price changed.'));
  await requestBooking(offering, () =>
    vi
      .mocked(serviceOfferings)
      .mockImplementation((serviceId) =>
        serviceId === 'plumbers' ? new Promise((resolve) => (late = resolve)) : Promise.resolve([]),
      ),
  );
  await screen.findByRole('alert');
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Service' }), 'tap_repair');
  await waitFor(() => expect(serviceOfferings).toHaveBeenLastCalledWith('tap_repair', undefined));
  late([{ ...offering, pricePaise: 18000 }]);
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(screen.queryByRole('option', { name: /Tap inspection/ })).not.toBeInTheDocument();
});
