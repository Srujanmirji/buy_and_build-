import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminListing, AdminListingPage } from '@buybuild/contracts/types';

vi.mock('../admin.api');
vi.mock('../../../shared/api/listings.api');

import { ApiError } from '../../../shared/api/problem';
import { takeDownListing } from '../../../shared/api/listings.api';
import { fetchAdminListings } from '../admin.api';
import { ListingSearch } from '../components/ListingSearch';

const LIVE: AdminListing = {
  id: '6f1c2b0e-4f7a-4d2b-9c1e-2a3b4c5d6e7f',
  listingCode: 'PROP-2026-000001',
  title: '2 BHK near the park',
  status: 'published',
  city: 'Hubballi',
  localityPublic: 'Vidyanagar',
  reviewerFeedback: null,
  createdAt: '2026-12-01T10:00:00.000Z',
  owner: {
    id: '11111111-1111-4111-8111-111111111111',
    fullName: 'Asha Kulkarni',
    phone: '+919845012345',
  },
};

const other = (n: number, fields: Partial<AdminListing>): AdminListing => ({
  ...LIVE,
  id: `${n}f1c2b0e-4f7a-4d2b-9c1e-2a3b4c5d6e7f`,
  listingCode: `PROP-2026-00000${n}`,
  title: `Listing ${n}`,
  ...fields,
});

const DOWN = other(2, {
  title: 'Plot on the ring road',
  status: 'rejected',
  reviewerFeedback: 'Listed without the owner’s consent.',
});

function Where() {
  return <div data-testid="where">{useLocation().search}</div>;
}

function renderAt(search: string, canTakeDown = true) {
  return render(
    <MemoryRouter initialEntries={[`/admin${search}`]}>
      <ListingSearch canTakeDown={canTakeDown} />
      <Where />
    </MemoryRouter>,
  );
}

const where = () => new URLSearchParams(screen.getByTestId('where').textContent ?? '');
const row = async (code: string) => (await screen.findByText(code)).closest('li') as HTMLElement;
const pageOf = (items: AdminListing[], hasMore = false): AdminListingPage => ({ items, hasMore });

async function openTakeDown(card: HTMLElement, reason: string) {
  fireEvent.click(within(card).getByRole('button', { name: 'Take down' }));
  fireEvent.change(within(card).getByLabelText('Reason the owner will see'), {
    target: { value: reason },
  });
}

describe('ListingSearch', () => {
  beforeEach(() => {
    vi.mocked(fetchAdminListings).mockReset();
    vi.mocked(takeDownListing).mockReset();
  });

  it('offers no take-down to staff the server would refuse, and says who can', async () => {
    vi.mocked(fetchAdminListings).mockResolvedValue(pageOf([LIVE]));
    renderAt('', false);

    const card = await row(LIVE.listingCode);
    expect(within(card).queryByRole('button', { name: 'Take down' })).not.toBeInTheDocument();
    expect(screen.getByText(/Only a moderator can take a listing down/)).toBeInTheDocument();
  });

  it('searches with the filters in the URL and shows who owns each listing', async () => {
    vi.mocked(fetchAdminListings).mockResolvedValue(pageOf([LIVE]));
    renderAt('?tab=listings&q=9845012345&status=published&city=Hubballi');

    const card = await row(LIVE.listingCode);
    expect(fetchAdminListings).toHaveBeenCalledWith({
      q: '9845012345',
      status: 'published',
      city: 'Hubballi',
      offset: 0,
      limit: 25,
    });
    expect(within(card).getByText(LIVE.title)).toBeInTheDocument();
    expect(within(card).getByText('Live')).toBeInTheDocument();
    expect(within(card).getByText('Asha Kulkarni')).toBeInTheDocument();
    expect(within(card).getByText('+91 98450 12345')).toBeInTheDocument();
    // The form starts from the URL, so a shared link opens on the same search.
    expect(screen.getByLabelText('Code, owner phone, title or name')).toHaveValue('9845012345');
    expect(screen.getByLabelText('Status')).toHaveValue('published');
    expect(screen.getByLabelText('City')).toHaveValue('Hubballi');
  });

  it('ignores a status in the URL that is not one, rather than failing every load', async () => {
    vi.mocked(fetchAdminListings).mockResolvedValue(pageOf([LIVE]));
    renderAt('?tab=listings&status=live');

    await row(LIVE.listingCode);
    expect(fetchAdminListings).toHaveBeenCalledWith({ offset: 0, limit: 25 });
    expect(screen.getByLabelText('Status')).toHaveValue('');
  });

  it('shows a loading state, then says when nothing matches', async () => {
    let finish: (value: AdminListingPage) => void = () => {};
    vi.mocked(fetchAdminListings).mockReturnValue(new Promise((resolve) => (finish = resolve)));
    renderAt('?tab=listings&q=nothing');

    expect(screen.getByRole('status')).toHaveTextContent('Loading listings');
    finish(pageOf([]));

    expect(await screen.findByText('No listing matches that.')).toBeInTheDocument();
  });

  it('shows only the latest search when an earlier one answers last', async () => {
    const answers: Array<(value: AdminListingPage) => void> = [];
    vi.mocked(fetchAdminListings).mockImplementation(
      () => new Promise((resolve) => answers.push(resolve)),
    );
    renderAt('?tab=listings&q=first');
    await waitFor(() => expect(answers).toHaveLength(1));

    fireEvent.change(screen.getByLabelText('Code, owner phone, title or name'), {
      target: { value: 'second' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(answers).toHaveLength(2));

    answers[1]!(pageOf([other(3, { title: 'Second result' })]));
    expect(await screen.findByText('Second result')).toBeInTheDocument();
    answers[0]!(pageOf([other(4, { title: 'First result' })]));

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.queryByText('First result')).not.toBeInTheDocument();
    expect(screen.getByText('Second result')).toBeInTheDocument();
  });

  it('reports a failed search and tries again on request', async () => {
    vi.mocked(fetchAdminListings)
      .mockRejectedValueOnce(new Error('Could not load listings.'))
      .mockResolvedValueOnce(pageOf([LIVE]));
    renderAt('?tab=listings');

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load listings.');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText(LIVE.listingCode)).toBeInTheDocument();
    expect(fetchAdminListings).toHaveBeenCalledTimes(2);
  });

  it('puts a new search’s filters in the URL but not the typed text, from the first page', async () => {
    vi.mocked(fetchAdminListings).mockResolvedValue(pageOf([]));
    renderAt('?tab=listings&offset=50');
    await screen.findByText('Nothing on this page.');

    fireEvent.change(screen.getByLabelText('Code, owner phone, title or name'), {
      target: { value: ' PROP-2026-000001 ' },
    });
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'rejected' } });
    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Dharwad' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));

    await waitFor(() => expect(where().get('status')).toBe('rejected'));
    expect(Object.fromEntries(where())).toEqual({
      tab: 'listings',
      status: 'rejected',
      city: 'Dharwad',
    });
    await waitFor(() =>
      expect(fetchAdminListings).toHaveBeenLastCalledWith({
        q: 'PROP-2026-000001',
        status: 'rejected',
        city: 'Dharwad',
        offset: 0,
        limit: 25,
      }),
    );
  });

  it('keeps what was typed while paging, though the address never has it', async () => {
    vi.mocked(fetchAdminListings).mockResolvedValue(pageOf([LIVE], true));
    renderAt('?tab=listings');
    await screen.findByText(LIVE.listingCode);

    fireEvent.change(screen.getByLabelText('Code, owner phone, title or name'), {
      target: { value: '98450 12345' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Next page' }));

    await waitFor(() =>
      expect(fetchAdminListings).toHaveBeenLastCalledWith({
        q: '98450 12345',
        offset: 25,
        limit: 25,
      }),
    );
    expect(where().has('q')).toBe(false);
    expect(screen.getByLabelText('Code, owner phone, title or name')).toHaveValue('98450 12345');
  });

  it('pages forward and back with the offset in the URL, landing on the new page', async () => {
    vi.mocked(fetchAdminListings).mockResolvedValue(pageOf([LIVE], true));
    renderAt('?tab=listings');
    await screen.findByText(LIVE.listingCode);
    expect(screen.queryByRole('button', { name: 'Previous page' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));

    await waitFor(() => expect(where().get('offset')).toBe('25'));
    await waitFor(() =>
      expect(fetchAdminListings).toHaveBeenLastCalledWith({ offset: 25, limit: 25 }),
    );
    const heading = await screen.findByRole('heading', { name: 'Showing 26–26' });
    await waitFor(() => expect(heading).toHaveFocus());

    fireEvent.click(screen.getByRole('button', { name: 'Previous page' }));
    await waitFor(() => expect(where().has('offset')).toBe(false));
    await waitFor(() =>
      expect(fetchAdminListings).toHaveBeenLastCalledWith({ offset: 0, limit: 25 }),
    );
  });

  it('offers the first page when a later page has nothing on it', async () => {
    vi.mocked(fetchAdminListings).mockResolvedValue(pageOf([]));
    renderAt('?tab=listings&offset=75');

    fireEvent.click(await screen.findByRole('button', { name: 'Back to the first page' }));

    await waitFor(() => expect(where().has('offset')).toBe(false));
  });

  it.each(['rejected', 'draft', 'archived'] as const)(
    'offers no take-down for a %s listing',
    async (status) => {
      vi.mocked(fetchAdminListings).mockResolvedValue(pageOf([{ ...DOWN, status }]));
      renderAt('?tab=listings');

      const card = await row(DOWN.listingCode);
      expect(within(card).queryByRole('button', { name: 'Take down' })).not.toBeInTheDocument();
    },
  );

  it('takes a listing down with the reason the owner will read', async () => {
    vi.mocked(fetchAdminListings).mockResolvedValue(pageOf([LIVE, DOWN]));
    vi.mocked(takeDownListing).mockResolvedValue(undefined);
    renderAt('?tab=listings');

    // A listing already down shows why it went.
    const down = await row(DOWN.listingCode);
    expect(within(down).getByText(/Listed without the owner’s consent/)).toBeInTheDocument();

    const live = await row(LIVE.listingCode);
    fireEvent.click(within(live).getByRole('button', { name: 'Take down' }));
    const reason = within(live).getByLabelText('Reason the owner will see');
    expect(reason).toHaveFocus();
    expect(reason).toHaveAccessibleDescription(/leaves the site at once/);
    const confirm = within(live).getByRole('button', { name: 'Confirm take-down' });
    expect(confirm).toBeDisabled();
    expect(confirm).toHaveAccessibleDescription('Write the reason to confirm.');

    fireEvent.change(reason, { target: { value: '  Fraud complaint from the real owner.  ' } });
    fireEvent.click(confirm);

    await waitFor(() =>
      expect(takeDownListing).toHaveBeenCalledWith(LIVE.id, 'Fraud complaint from the real owner.'),
    );
    expect(await within(live).findByText('Rejected or taken down')).toBeInTheDocument();
    expect(within(live).queryByRole('button', { name: 'Take down' })).not.toBeInTheDocument();
    // The reader stays on the listing they acted on.
    expect(within(live).getByText(LIVE.title)).toHaveFocus();
    expect(screen.getByRole('status')).toHaveTextContent(
      `${LIVE.listingCode} taken down. The owner has been told why.`,
    );
  });

  it('clears the notice once the search moves on', async () => {
    vi.mocked(fetchAdminListings).mockResolvedValue(pageOf([LIVE]));
    vi.mocked(takeDownListing).mockResolvedValue(undefined);
    renderAt('?tab=listings');
    const live = await row(LIVE.listingCode);
    await openTakeDown(live, 'Fraud');
    fireEvent.click(within(live).getByRole('button', { name: 'Confirm take-down' }));
    await screen.findByText(/taken down\. The owner has been told why/);

    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Dharwad' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));

    await waitFor(() =>
      expect(screen.queryByText(/The owner has been told why/)).not.toBeInTheDocument(),
    );
  });

  it('closes the form on Cancel and returns to the Take down button', async () => {
    vi.mocked(fetchAdminListings).mockResolvedValue(pageOf([LIVE]));
    renderAt('?tab=listings');
    const live = await row(LIVE.listingCode);
    const toggle = within(live).getByRole('button', { name: 'Take down' });

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(within(live).getByRole('button', { name: 'Cancel' }));

    expect(within(live).queryByLabelText('Reason the owner will see')).not.toBeInTheDocument();
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveFocus();
    expect(takeDownListing).not.toHaveBeenCalled();
  });

  it('keeps the form and the reason when the take-down fails for another reason', async () => {
    vi.mocked(fetchAdminListings).mockResolvedValue(pageOf([LIVE]));
    vi.mocked(takeDownListing).mockRejectedValue(new Error('Could not take this listing down.'));
    renderAt('?tab=listings');

    const live = await row(LIVE.listingCode);
    await openTakeDown(live, 'Fraud');
    fireEvent.click(within(live).getByRole('button', { name: 'Confirm take-down' }));

    expect(await within(live).findByRole('alert')).toHaveTextContent(
      'Could not take this listing down.',
    );
    expect(within(live).getByLabelText('Reason the owner will see')).toHaveValue('Fraud');
    expect(within(live).getByText('Live')).toBeInTheDocument();
  });

  it('re-reads the list when the listing was already changed by someone else', async () => {
    vi.mocked(fetchAdminListings)
      .mockResolvedValueOnce(pageOf([LIVE]))
      .mockResolvedValueOnce(pageOf([{ ...LIVE, status: 'paused' }]));
    vi.mocked(takeDownListing).mockRejectedValue(new ApiError(404, 'It may already be down.'));
    renderAt('?tab=listings');

    const live = await row(LIVE.listingCode);
    await openTakeDown(live, 'Fraud');
    fireEvent.click(within(live).getByRole('button', { name: 'Confirm take-down' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      `${LIVE.listingCode}: It may already be down.`,
    );
    expect(await within(await row(LIVE.listingCode)).findByText('Paused')).toBeInTheDocument();
    expect(fetchAdminListings).toHaveBeenCalledTimes(2);
  });
});
