import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('../../../shared/api/businesses.api');
vi.mock('../../../shared/api/interests.api', async (original) => ({
  ...(await original<typeof import('../../../shared/api/interests.api')>()),
  interestSummary: vi.fn().mockResolvedValue({
    thisMonth: 0,
    lastMonth: 0,
    thisWeek: 0,
    today: 0,
    topService: null,
    topArea: null,
    areas: [],
    recent: [],
  }),
}));
vi.mock('../../../shared/api/provider-checks.api', async (original) => ({
  ...(await original<typeof import('../../../shared/api/provider-checks.api')>()),
  myChecks: vi.fn().mockResolvedValue({
    kinds: ['identity', 'gstin', 'trade_licence'],
    checks: [],
    isVerified: false,
  }),
}));

import type { OwnProvider } from '@buybuild/contracts/types';
import {
  changeBusinessStatus,
  myBusinesses,
  updateBusiness,
} from '../../../shared/api/businesses.api';
import { ApiError } from '../../../shared/api/problem';
import { AccountBusinessPage } from '../routes/AccountBusinessPage';

const BUSINESS: OwnProvider = {
  id: '9b2f1c4e-0000-4000-8000-0000000000e1',
  listingCode: 'SRV-2026-000001',
  businessName: 'Hubli Plumbing Works',
  category: 'plumbers',
  about: 'Leak repairs and new fittings',
  locality: 'Deshpande Nagar',
  city: 'Dharwad',
  experienceYears: 4,
  projectsCompleted: 12,
  ratingCount: 0,
  averageRating: null,
  isVerified: true,
  publishedAt: '2026-11-01T10:00:00.000Z',
  status: 'published',
  reviewerFeedback: null,
};

const renderPage = async (business: OwnProvider = BUSINESS) => {
  vi.mocked(myBusinesses).mockResolvedValue([business]);
  render(
    <MemoryRouter>
      <AccountBusinessPage />
    </MemoryRouter>,
  );
  await screen.findByRole('heading', { name: business.businessName });
};

const actions = () => screen.getByRole('group', { name: 'Business actions' });
const actionNames = () =>
  within(actions())
    .getAllByRole('button')
    .map((button) => button.textContent);

describe('managing a business from the dashboard', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(cleanup);

  test.each([
    ['published', 'Live', ['Edit details', 'Pause', 'Unlist']],
    ['unavailable', 'Paused by you', ['Edit details', 'Resume', 'Unlist']],
    ['paused', 'Paused by our team', ['Edit details', 'Fix and send for review']],
    ['pending_review', 'Under review', ['Edit details']],
  ] as const)('a %s business says %s and offers only its actions', async (status, label, names) => {
    await renderPage({ ...BUSINESS, status });
    expect(screen.getByText(label, { exact: false })).toBeInTheDocument();
    expect(actionNames()).toEqual(names);
  });

  test('a team-paused business shows the reason and no Resume', async () => {
    await renderPage({ ...BUSINESS, status: 'paused', reviewerFeedback: 'Photos are not yours' });
    expect(screen.getByRole('alert')).toHaveTextContent('Photos are not yours');
    expect(within(actions()).queryByRole('button', { name: 'Resume' })).toBeNull();
  });

  test('an unlisted business is read-only, with no link to its gone listing', async () => {
    await renderPage({ ...BUSINESS, status: 'archived' });
    expect(screen.getByText('Unlisted', { exact: false })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Business actions' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'View my listing' })).toBeNull();
    expect(screen.getByRole('link', { name: 'List again' })).toHaveAttribute(
      'href',
      '/services/list-your-business',
    );
  });

  test('only a live business links to its public listing', async () => {
    await renderPage({ ...BUSINESS, status: 'unavailable' });
    expect(screen.queryByRole('link', { name: 'View my listing' })).toBeNull();
  });

  test('sending for review calls request_review and shows the new state', async () => {
    vi.mocked(changeBusinessStatus).mockResolvedValue({ ...BUSINESS, status: 'pending_review' });
    await renderPage({ ...BUSINESS, status: 'paused', reviewerFeedback: 'Fix the photos' });
    await userEvent.click(screen.getByRole('button', { name: 'Fix and send for review' }));
    expect(changeBusinessStatus).toHaveBeenCalledWith(BUSINESS.listingCode, 'request_review');
    expect(await screen.findByText('Under review', { exact: false })).toBeInTheDocument();
  });

  test('while editing, the status buttons wait, so an unsaved draft is never thrown away', async () => {
    await renderPage({ ...BUSINESS, status: 'paused', reviewerFeedback: 'Fix the photos' });
    await userEvent.click(screen.getByRole('button', { name: 'Edit details' }));
    expect(screen.getByRole('button', { name: 'Fix and send for review' })).toBeDisabled();
    expect(screen.getByText('Save or cancel your edits first.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('button', { name: 'Fix and send for review' })).toBeEnabled();
  });

  test('a saved edit says so and takes focus, so the owner knows it worked', async () => {
    vi.mocked(updateBusiness).mockResolvedValue({ ...BUSINESS, about: 'New fittings only' });
    await renderPage();
    await userEvent.click(screen.getByRole('button', { name: 'Edit details' }));
    const about = screen.getByLabelText('About');
    await userEvent.clear(about);
    await userEvent.type(about, 'New fittings only');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    const notice = await screen.findByText('Saved. Our team will check the changes.');
    await waitFor(() => expect(notice).toHaveFocus());
  });

  test('a confirmed unlist is announced', async () => {
    vi.mocked(changeBusinessStatus).mockResolvedValue({ ...BUSINESS, status: 'archived' });
    await renderPage();
    await userEvent.click(within(actions()).getByRole('button', { name: 'Unlist' }));
    await userEvent.click(screen.getByRole('button', { name: 'Unlist for good' }));
    const notice = await screen.findByText(/^Unlisted\. Its quotes/);
    await waitFor(() => expect(notice).toHaveFocus());
  });

  test('a change that finishes after switching business does not touch the new one', async () => {
    const other = {
      ...BUSINESS,
      id: '9b2f1c4e-0000-4000-8000-0000000000e2',
      listingCode: 'SRV-2026-000002',
      businessName: 'Dharwad Electricals',
    };
    vi.mocked(myBusinesses).mockResolvedValue([BUSINESS, other]);
    let fail: (cause: Error) => void = () => {};
    vi.mocked(changeBusinessStatus).mockReturnValue(new Promise((_, reject) => (fail = reject)));
    render(
      <MemoryRouter>
        <AccountBusinessPage />
      </MemoryRouter>,
    );
    await screen.findByRole('heading', { name: BUSINESS.businessName });
    await userEvent.click(within(actions()).getByRole('button', { name: 'Pause' }));
    await userEvent.selectOptions(screen.getByLabelText('Business'), other.listingCode);
    await screen.findByRole('heading', { name: other.businessName });
    fail(new ApiError(409, 'Could not pause Hubli Plumbing Works.'));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByText('Could not pause Hubli Plumbing Works.')).toBeNull();
  });

  test('unlisting asks first, and cancelling sends nothing', async () => {
    vi.mocked(changeBusinessStatus).mockResolvedValue({ ...BUSINESS, status: 'archived' });
    await renderPage();
    await userEvent.click(within(actions()).getByRole('button', { name: 'Unlist' }));
    expect(changeBusinessStatus).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Keep it listed' }));
    expect(changeBusinessStatus).not.toHaveBeenCalled();

    await userEvent.click(within(actions()).getByRole('button', { name: 'Unlist' }));
    await userEvent.click(screen.getByRole('button', { name: 'Unlist for good' }));
    expect(changeBusinessStatus).toHaveBeenCalledWith(BUSINESS.listingCode, 'unlist');
    expect(await screen.findByRole('link', { name: 'List again' })).toBeInTheDocument();
  });

  test('a conflict shows the server’s message and reloads the business', async () => {
    vi.mocked(changeBusinessStatus).mockRejectedValue(
      new ApiError(409, 'Our team paused this business while you were away.'),
    );
    await renderPage();
    vi.mocked(myBusinesses).mockResolvedValue([{ ...BUSINESS, status: 'paused' }]);
    await userEvent.click(within(actions()).getByRole('button', { name: 'Pause' }));
    expect(
      await screen.findByText('Our team paused this business while you were away.'),
    ).toBeInTheDocument();
    expect(await screen.findByText('Paused by our team', { exact: false })).toBeInTheDocument();
    expect(myBusinesses).toHaveBeenCalledTimes(2);
  });

  test.each(['Business name', 'About', 'Locality'])(
    'a phone number in %s is blocked before anything is sent',
    async (field) => {
      await renderPage();
      await userEvent.click(screen.getByRole('button', { name: 'Edit details' }));
      const input = screen.getByLabelText(field);
      await userEvent.clear(input);
      await userEvent.type(input, 'Call 9876543210');
      await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
      expect(await screen.findByText(/phone number|contact/i)).toBeInTheDocument();
      expect(input).toHaveFocus();
      expect(updateBusiness).not.toHaveBeenCalled();
    },
  );

  test.each([
    ['Deshpande Nagar', 'Deshpande Nagar, Dharwad'],
    ['', 'Dharwad'],
  ])('says where a business with the locality "%s" is', async (locality, place) => {
    await renderPage({ ...BUSINESS, locality });
    expect(screen.getByText((text) => text.endsWith(` · ${place}`))).toBeInTheDocument();
  });

  test('a business listed without a locality can still be edited', async () => {
    vi.mocked(updateBusiness).mockResolvedValue({
      ...BUSINESS,
      locality: '',
      businessName: 'Hubli Pipes',
    });
    await renderPage({ ...BUSINESS, locality: '' });
    await userEvent.click(screen.getByRole('button', { name: 'Edit details' }));
    const name = screen.getByLabelText('Business name');
    await userEvent.clear(name);
    await userEvent.type(name, 'Hubli Pipes');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(updateBusiness).toHaveBeenCalledWith(BUSINESS.listingCode, {
      businessName: 'Hubli Pipes',
    });
  });

  test.each([
    ['Pincode', '', 'A pincode can be changed but not removed.'],
    ['Locality', '', 'A locality can be changed but not removed.'],
    ['Business name', '  a  ', 'Enter at least 2 characters.'],
    ['Pincode', '58000', 'Enter a 6-digit pincode.'],
  ])(
    '%s set to "%s" is refused at the field, and nothing is sent',
    async (field, value, message) => {
      await renderPage({ ...BUSINESS, pincode: '580001' });
      await userEvent.click(screen.getByRole('button', { name: 'Edit details' }));
      const input = screen.getByLabelText(field, { exact: false });
      await userEvent.clear(input);
      if (value) await userEvent.type(input, value);
      await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
      expect(await screen.findByText(message)).toBeInTheDocument();
      expect(input).toHaveFocus();
      expect(updateBusiness).not.toHaveBeenCalled();
    },
  );

  test('only the changed fields are sent', async () => {
    vi.mocked(updateBusiness).mockResolvedValue({ ...BUSINESS, businessName: 'Hubli Plumbing Co' });
    await renderPage();
    await userEvent.click(screen.getByRole('button', { name: 'Edit details' }));
    const name = screen.getByLabelText('Business name');
    await userEvent.clear(name);
    await userEvent.type(name, 'Hubli Plumbing Co');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(updateBusiness).toHaveBeenCalledWith(BUSINESS.listingCode, {
      businessName: 'Hubli Plumbing Co',
    });
    expect(await screen.findByRole('heading', { name: 'Hubli Plumbing Co' })).toBeInTheDocument();
  });
});

describe('the hint for a business nobody has asked about yet', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(cleanup);

  test('offers to share a listing people can open, and not one they cannot', async () => {
    await renderPage();
    expect(await screen.findByRole('link', { name: 'Share my listing' })).toHaveAttribute(
      'href',
      expect.stringContaining('https://wa.me/'),
    );
    cleanup();

    await renderPage({ ...BUSINESS, status: 'pending_review' });
    await screen.findByText(/No one has tapped/);
    expect(screen.queryByRole('link', { name: 'Share my listing' })).toBeNull();
  });
});
