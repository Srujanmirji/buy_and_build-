import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import type { BuyerRequirementForSeller, MyBuyerRequirement } from '@buybuild/contracts/types';
import * as api from '../../../shared/api/requirements.api';
import { ApiError } from '../../../shared/api/problem';
import { clearSession } from '../../../shared/stores/session.store';
import { signInAsBuyer } from '../../../test/sessionTestUtils';
import { BrowseRequirementsPage } from '../routes/BrowseRequirementsPage';
import { MyRequirementsPage } from '../routes/MyRequirementsPage';
import { PostRequirementPage } from '../routes/PostRequirementPage';

const ID = '11111111-1111-4111-8111-111111111111';
const BUYER_PHONE = '+919845012345';

const MINE: MyBuyerRequirement = {
  id: ID,
  status: 'open',
  intent: 'rent',
  propertyTypes: ['apartment'],
  city: 'Pune',
  localities: ['Baner'],
  budgetMinPaise: 10_000_00,
  budgetMaxPaise: 25_000_00,
  bedrooms: [2],
  furnishing: [],
  contactPreference: 'in_app',
  responseCount: 1,
  createdAt: '2026-12-10T00:00:00.000Z',
  updatedAt: '2026-12-10T00:00:00.000Z',
};

const FOR_SELLER: BuyerRequirementForSeller = {
  id: ID,
  intent: 'buy',
  propertyTypes: ['villa'],
  city: 'Goa',
  localities: [],
  bedrooms: [],
  furnishing: [],
  hasResponded: false,
  buyerPhone: null,
  createdAt: '2026-12-10T00:00:00.000Z',
};

const renderAt = (element: React.ReactElement, path = '/') =>
  render(<MemoryRouter initialEntries={[path]}>{element}</MemoryRouter>);

beforeEach(() => {
  clearSession();
});
afterEach(() => vi.restoreAllMocks());

describe('post what you are looking for', () => {
  async function fillRent(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole('radio', { name: 'Rent' }));
    await user.click(screen.getByRole('checkbox', { name: 'Flat / Apartment' }));
    await user.type(screen.getByRole('textbox', { name: 'City' }), 'Pune');
    await user.selectOptions(screen.getByLabelText(/Monthly budget/), '₹10,000 – ₹25,000/mo');
    await user.click(screen.getByRole('checkbox', { name: '2 BHK' }));
  }

  test('sends every answer, with the budget in paise, and confirms', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    const post = vi.spyOn(api, 'postRequirement').mockResolvedValue({ ...MINE, responseCount: 0 });
    renderAt(<PostRequirementPage />);

    await fillRent(user);
    await user.click(screen.getByRole('button', { name: 'Post requirement' }));

    expect(await screen.findByRole('heading', { name: 'Your requirement is posted' })).toBeInTheDocument();
    expect(post).toHaveBeenCalledWith({
      intent: 'rent',
      propertyTypes: ['apartment'],
      city: 'Pune',
      budgetMinPaise: 1_000_000,
      budgetMaxPaise: 2_500_000,
      bedrooms: [2],
      contactPreference: 'in_app',
    });
  });

  test('refuses an empty form out loud and sends nothing', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    const post = vi.spyOn(api, 'postRequirement');
    renderAt(<PostRequirementPage />);

    await user.click(screen.getByRole('button', { name: 'Post requirement' }));

    expect(screen.getByRole('alert')).toHaveTextContent('answers need fixing');
    expect(screen.getByText('Tell us which city.')).toBeInTheDocument();
    expect(screen.getByText('Choose at least one kind of property.')).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  test('signed out, asks to sign in first and posts nothing', async () => {
    const user = userEvent.setup();
    const post = vi.spyOn(api, 'postRequirement');
    renderAt(<PostRequirementPage />);

    await fillRent(user);
    await user.click(screen.getByRole('button', { name: 'Post requirement' }));

    expect(await screen.findByRole('dialog', { name: 'Sign in to post your requirement' })).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  test('shows the server’s reason when the ten-open limit is reached, and where to manage them', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    vi.spyOn(api, 'postRequirement').mockRejectedValue(
      new ApiError(409, 'You can keep 10 requirements open. Close one to post another.', 'TOO_MANY_REQUIREMENTS'),
    );
    renderAt(<PostRequirementPage />);

    await fillRent(user);
    await user.click(screen.getByRole('button', { name: 'Post requirement' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('You can keep 10 requirements open. Close one to post another.');
    expect(screen.getByRole('link', { name: 'Manage my requirements' })).toHaveAttribute('href', '/properties/requirements/mine');
  });
});

describe('my requirements', () => {
  test('lists each with its status, responses, and no phone number anywhere', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    vi.spyOn(api, 'fetchMyRequirements').mockResolvedValue([
      MINE,
      { ...MINE, id: '22222222-2222-4222-8222-222222222222', status: 'removed', removedReason: 'Spam', responseCount: 0 },
    ]);
    vi.spyOn(api, 'fetchRequirementResponses').mockResolvedValue([
      {
        id: 'r1',
        responderName: 'Sunrise Realty',
        responderKind: 'agent',
        listingCode: 'PROP-2026-000009',
        message: 'I have a 2 BHK in Baner.',
        createdAt: '2026-12-11T00:00:00.000Z',
      },
    ]);
    const { container } = renderAt(<MyRequirementsPage />);

    expect(await screen.findByText('1 response')).toBeInTheDocument();
    expect(screen.getByText('Removed by our team')).toBeInTheDocument();
    expect(screen.getByText(/Spam/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Show the response' }));
    expect(await screen.findByText('Sunrise Realty')).toBeInTheDocument();
    expect(screen.getByText('I have a 2 BHK in Baner.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View listing PROP-2026-000009' })).toHaveAttribute('href', '/properties/PROP-2026-000009');
    expect(screen.getByText(/no reply from here/)).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/\+91|tel:|\d{10}/);
    // A removed one can only be deleted.
    expect(screen.getAllByRole('link', { name: /^Change/ })).toHaveLength(1);
  });

  test('closing sends the status; deleting asks first and then removes it from the list', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    vi.spyOn(api, 'fetchMyRequirements').mockResolvedValue([{ ...MINE, responseCount: 0 }]);
    const update = vi.spyOn(api, 'updateRequirement').mockResolvedValue({ ...MINE, responseCount: 0, status: 'closed' });
    const remove = vi.spyOn(api, 'deleteRequirement').mockResolvedValue();
    renderAt(<MyRequirementsPage />);

    await user.click(await screen.findByRole('button', { name: /^Close/ }));
    expect(update).toHaveBeenCalledWith(ID, { status: 'closed' });
    expect(await screen.findByRole('button', { name: /^Reopen/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Delete/ }));
    expect(remove).not.toHaveBeenCalled();
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete for good' }));
    expect(remove).toHaveBeenCalledWith(ID);
    expect(await screen.findByText('You have not posted a requirement yet.')).toBeInTheDocument();
  });

  test('says so when the list cannot load, and offers another try', async () => {
    signInAsBuyer();
    vi.spyOn(api, 'fetchMyRequirements').mockRejectedValue(new Error('Could not load your requirements.'));
    renderAt(<MyRequirementsPage />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load your requirements.');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});

describe('browse buyer requirements', () => {
  test('responds with a message and shows the buyer’s number only from the API’s answer', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    vi.spyOn(api, 'browseRequirements').mockResolvedValue({
      items: [
        FOR_SELLER,
        { ...FOR_SELLER, id: '33333333-3333-4333-8333-333333333333', city: 'Surat', hasResponded: true, buyerPhone: null },
      ],
      total: 2,
    });
    const respond = vi.spyOn(api, 'respondToRequirement').mockResolvedValue({ buyerPhone: BUYER_PHONE });
    const { container } = renderAt(<BrowseRequirementsPage />);

    await screen.findByRole('heading', { name: /Goa/ });
    // Before responding there is no number, and a responded one the buyer keeps private shows none.
    expect(container.textContent).not.toMatch(/9845|tel:/);
    expect(screen.getByText(/no number to show you/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Respond/ }));
    await user.type(screen.getByRole('textbox', { name: 'Your message' }), '  I have a villa in Candolim.  ');
    await user.type(screen.getByRole('textbox', { name: /listings that fits/ }), 'PROP-2026-000009');
    await user.click(screen.getByRole('button', { name: 'Send response' }));

    expect(respond).toHaveBeenCalledWith(ID, { message: 'I have a villa in Candolim.', listingCode: 'PROP-2026-000009' });
    const phone = await screen.findByRole('link', { name: '+91 98450 12345' });
    expect(phone).toHaveAttribute('href', `tel:${BUYER_PHONE}`);
  });

  test('needs a message before it sends', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    vi.spyOn(api, 'browseRequirements').mockResolvedValue({ items: [FOR_SELLER], total: 1 });
    const respond = vi.spyOn(api, 'respondToRequirement');
    renderAt(<BrowseRequirementsPage />);

    await user.click(await screen.findByRole('button', { name: /^Respond/ }));
    await user.click(screen.getByRole('button', { name: 'Send response' }));

    expect(screen.getByText('Write a message for the buyer.')).toBeInTheDocument();
    expect(respond).not.toHaveBeenCalled();
  });

  test('someone who is not eligible is told how to become so', async () => {
    signInAsBuyer();
    vi.spyOn(api, 'browseRequirements').mockRejectedValue(
      new ApiError(403, 'Requirements are open to approved agents and builders, and to owners with a live listing', 'REQUIREMENTS_FOR_SELLERS'),
    );
    renderAt(<BrowseRequirementsPage />);

    expect(await screen.findByRole('heading', { name: /agents, builders and owners with a live listing/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Apply as an agent or builder' })).toHaveAttribute('href', '/agent');
    expect(screen.getByRole('link', { name: 'Post a property' })).toHaveAttribute('href', '/properties/post');
  });

  test('filters and paging ask the API for the same things the address says', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    const browse = vi.spyOn(api, 'browseRequirements').mockResolvedValue({ items: [FOR_SELLER], total: 45 });
    renderAt(<BrowseRequirementsPage />, '/properties/requirements/browse?city=Goa&intent=buy&page=2');

    await waitFor(() =>
      expect(browse).toHaveBeenCalledWith({ city: 'Goa', intent: 'buy', propertyType: undefined, limit: 20, offset: 20 }),
    );
    await user.click(await screen.findByRole('button', { name: 'Next page' }));
    await waitFor(() => expect(browse).toHaveBeenLastCalledWith(expect.objectContaining({ offset: 40 })));
  });
});
