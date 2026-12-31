import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { EditRequirementPage } from '../routes/EditRequirementPage';
import type { BuyerRequirementForSeller, MyBuyerRequirement } from '@buybuild/contracts/types';
import * as api from '../../../shared/api/requirements.api';
import * as blocks from '../../../shared/api/blocks.api';
import * as reports from '../../../shared/api/reports.api';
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

// A data router, which the unsaved-changes guard needs.
const renderAt = (element: React.ReactElement, path = '/') =>
  render(<RouterProvider router={createMemoryRouter([{ path: '*', element }], { initialEntries: [path] })} />);

beforeEach(() => {
  sessionStorage.clear();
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
        repliedAt: null,
        replyMessage: null,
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
  test('holds the shape of the cards while the list loads', () => {
    vi.spyOn(api, 'browseRequirements').mockReturnValue(new Promise(() => {}));
    renderAt(<BrowseRequirementsPage />);
    const loading = screen.getByRole('status', { name: 'Loading requirements' });
    expect(loading.querySelectorAll('.requirements-item')).toHaveLength(4);
  });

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

    expect(await screen.findByRole('heading', { name: /agents, builders and owners with a live listing we have checked/ })).toBeInTheDocument();
    // An owner whose listing is live but not checked yet is told what they are waiting for.
    expect(screen.getByText(/If yours is live, this page opens once we have checked it/)).toBeInTheDocument();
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

describe('report or block, on requirements', () => {
  const BLOCK = { id: 'b1', label: 'Buyer looking in Goa', blockedAt: '2026-12-20T00:00:00.000Z' };
  const SECOND = { ...FOR_SELLER, id: '33333333-3333-4333-8333-333333333333', city: 'Surat' };
  const RESPONSE = {
    id: 'r1',
    responderName: 'Sunrise Realty',
    responderKind: 'agent' as const,
    listingCode: null,
    message: 'I have a 2 BHK in Baner.',
    createdAt: '2026-12-11T00:00:00.000Z',
    repliedAt: null,
    replyMessage: null,
  };

  const blockResponder = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(await screen.findByRole('button', { name: 'Show the response' }));
    await user.click(await screen.findByRole('button', { name: /^Report or block.*Sunrise Realty/ }));
    await user.click(screen.getByRole('button', { name: /^Block the person who responded/ }));
    await user.click(screen.getByRole('button', { name: /^Block: / }));
  };

  test('each post has its own control and form, and a report goes to that post', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    vi.spyOn(api, 'browseRequirements').mockResolvedValue({ items: [FOR_SELLER, SECOND], total: 2 });
    const send = vi.spyOn(reports, 'reportRequirement').mockResolvedValue({ status: 'received' });
    const { container } = renderAt(<BrowseRequirementsPage />);

    await user.click(await screen.findByRole('button', { name: /^Report or block.*in Goa/ }));
    await user.click(screen.getByRole('button', { name: /^Report this post.*in Goa/ }));
    await user.click(screen.getByRole('button', { name: /^Report or block.*in Surat/ }));
    await user.click(screen.getByRole('button', { name: /^Report this post.*in Surat/ }));
    const goa = within(screen.getByRole('group', { name: /What is wrong with this post\?.*Goa/ }));
    const surat = within(screen.getByRole('group', { name: /What is wrong with this post\?.*Surat/ }));
    await user.click(goa.getByRole('radio', { name: /Not genuine/ }));
    await user.click(surat.getByRole('radio', { name: /Wrong details/ }));
    // Two open forms: separate radio groups and no id used twice.
    expect(goa.getByRole('radio', { name: /Not genuine/ })).toBeChecked();
    const ids = [...container.querySelectorAll('[id]')].map((node) => node.id);
    expect(new Set(ids).size).toBe(ids.length);

    await user.click(screen.getByRole('button', { name: /^Send report.*in Goa/ }));
    expect(send).toHaveBeenCalledWith(ID, { reason: 'not_genuine' });
    const said = await screen.findByText('Thanks — our team will check this post.');
    await waitFor(() => expect(said).toHaveFocus());
  });

  test('blocking a post removes it, keeps a focused Undo, and undo reads the board again', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    const browse = vi
      .spyOn(api, 'browseRequirements')
      .mockResolvedValueOnce({ items: [FOR_SELLER, SECOND], total: 2 })
      .mockResolvedValueOnce({ items: [SECOND], total: 1 })
      .mockResolvedValueOnce({ items: [FOR_SELLER, SECOND], total: 2 });
    const block = vi.spyOn(blocks, 'blockUser').mockResolvedValue(BLOCK);
    const unblock = vi.spyOn(blocks, 'unblockUser').mockResolvedValue();
    renderAt(<BrowseRequirementsPage />);

    await user.click(await screen.findByRole('button', { name: /^Report or block.*in Goa/ }));
    await user.click(screen.getByRole('button', { name: /^Block the person who posted it.*in Goa/ }));
    expect(screen.getByText(/Posts like this one from them leave your board/)).toBeInTheDocument();
    expect(screen.queryByText(/their leads leave your Leads/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Block: / }));

    expect(block).toHaveBeenCalledWith({ from: 'requirement', ref: ID });
    expect(await screen.findByText('1 requirement')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /in Goa/ })).not.toBeInTheDocument();
    expect(screen.getByText(/You blocked the person who posted it/)).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(unblock).toHaveBeenCalledWith(BLOCK.id);
    expect(await screen.findByRole('heading', { name: /in Goa/ })).toBeInTheDocument();
    expect(screen.getByText('Unblocked the person who posted it.')).toBeInTheDocument();
    expect(browse).toHaveBeenCalledTimes(3);
  });

  test('a response can be reported or blocked, and blocking refreshes the responses and the count', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    vi.spyOn(api, 'fetchMyRequirements')
      .mockResolvedValueOnce([MINE])
      .mockResolvedValueOnce([{ ...MINE, responseCount: 0 }]);
    const fetchResponses = vi
      .spyOn(api, 'fetchRequirementResponses')
      .mockResolvedValueOnce([RESPONSE])
      .mockResolvedValueOnce([]);
    const send = vi.spyOn(reports, 'reportResponse').mockResolvedValue({ status: 'received' });
    const block = vi.spyOn(blocks, 'blockUser').mockResolvedValue(BLOCK);
    renderAt(<MyRequirementsPage />);

    await user.click(await screen.findByRole('button', { name: 'Show the response' }));
    await user.click(await screen.findByRole('button', { name: /^Report or block.*Sunrise Realty/ }));
    await user.click(screen.getByRole('button', { name: /^Report this response/ }));
    await user.click(screen.getByRole('radio', { name: /Abusive or spam/ }));
    await user.click(screen.getByRole('button', { name: /^Send report/ }));
    expect(send).toHaveBeenCalledWith('r1', { reason: 'abusive' });

    await user.click(await screen.findByRole('button', { name: /^Block.*Sunrise Realty/ }));
    expect(screen.getByText(/Their responses are hidden/)).toBeInTheDocument();
    expect(screen.queryByText(/their leads leave your Leads/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Block: / }));

    expect(block).toHaveBeenCalledWith({ from: 'response', ref: 'r1' });
    expect(await screen.findByText('0 responses')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('I have a 2 BHK in Baner.')).not.toBeInTheDocument());
    expect(fetchResponses).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument();
  });

  test('after blocking the only responder, says nothing untrue; Undo is focused and brings the response back', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    vi.spyOn(api, 'fetchMyRequirements')
      .mockResolvedValueOnce([MINE])
      .mockResolvedValueOnce([{ ...MINE, responseCount: 0 }])
      .mockResolvedValueOnce([MINE]);
    vi.spyOn(api, 'fetchRequirementResponses')
      .mockResolvedValueOnce([RESPONSE])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([RESPONSE]);
    vi.spyOn(blocks, 'blockUser').mockResolvedValue(BLOCK);
    const unblock = vi.spyOn(blocks, 'unblockUser').mockResolvedValue();
    renderAt(<MyRequirementsPage />);
    await blockResponder(user);

    expect(await screen.findByText('0 responses')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText(/You blocked the person who responded/)).toHaveFocus());
    expect(screen.queryByText(/No responses yet/)).not.toBeInTheDocument();
    expect(screen.getByText(/No responses to show/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(unblock).toHaveBeenCalledWith(BLOCK.id);
    expect(await screen.findByText('I have a 2 BHK in Baner.')).toBeInTheDocument();
    expect(screen.getByText('Unblocked the person who responded.')).toHaveFocus();
  });

  test('a refresh that fails after a block keeps the list and its Undo', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    const fetchMine = vi
      .spyOn(api, 'fetchMyRequirements')
      .mockResolvedValueOnce([MINE])
      .mockRejectedValueOnce(new Error('offline'));
    vi.spyOn(api, 'fetchRequirementResponses').mockResolvedValueOnce([RESPONSE]).mockResolvedValueOnce([]);
    vi.spyOn(blocks, 'blockUser').mockResolvedValue(BLOCK);
    renderAt(<MyRequirementsPage />);
    await blockResponder(user);

    await waitFor(() => expect(screen.queryByText('I have a 2 BHK in Baner.')).not.toBeInTheDocument());
    expect(fetchMine).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument();
  });

  test('a slow refresh from the block does not overwrite the one from Undo', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    let answerBlock: (value: []) => void = () => undefined;
    let countBlock: (value: MyBuyerRequirement[]) => void = () => undefined;
    vi.spyOn(api, 'fetchMyRequirements')
      .mockResolvedValueOnce([MINE])
      .mockReturnValueOnce(new Promise((resolve) => (countBlock = resolve)))
      .mockResolvedValueOnce([MINE]);
    vi.spyOn(api, 'fetchRequirementResponses')
      .mockResolvedValueOnce([RESPONSE])
      .mockReturnValueOnce(new Promise((resolve) => (answerBlock = resolve)))
      .mockResolvedValueOnce([RESPONSE]);
    vi.spyOn(blocks, 'blockUser').mockResolvedValue(BLOCK);
    vi.spyOn(blocks, 'unblockUser').mockResolvedValue();
    renderAt(<MyRequirementsPage />);
    await blockResponder(user);
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await screen.findByText('Unblocked the person who responded.');

    await act(async () => {
      answerBlock([]);
      countBlock([{ ...MINE, responseCount: 0 }]);
    });
    expect(screen.getByText('I have a 2 BHK in Baner.')).toBeInTheDocument();
    expect(screen.getByText('1 response')).toBeInTheDocument();
  });

  test('responses that fail to come back after Undo can be asked for again', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    vi.spyOn(api, 'fetchMyRequirements')
      .mockResolvedValueOnce([MINE])
      .mockResolvedValueOnce([{ ...MINE, responseCount: 0 }])
      .mockResolvedValueOnce([MINE]);
    vi.spyOn(api, 'fetchRequirementResponses')
      .mockResolvedValueOnce([RESPONSE])
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce([RESPONSE]);
    vi.spyOn(blocks, 'blockUser').mockResolvedValue(BLOCK);
    vi.spyOn(blocks, 'unblockUser').mockResolvedValue();
    renderAt(<MyRequirementsPage />);
    await blockResponder(user);
    await screen.findByText('0 responses');
    // Gone before Undo, so it is Undo's own read that fails below.
    await waitFor(() => expect(screen.queryByText('I have a 2 BHK in Baner.')).not.toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Undo' }));

    expect(await screen.findByText('offline')).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Show the response' }));
    expect(await screen.findByText('I have a 2 BHK in Baner.')).toBeInTheDocument();
  });

  test('blocking one post keeps a reply being written to another, even if the board cannot be read again', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    let answer: (page: { items: BuyerRequirementForSeller[]; total: number }) => void = () => undefined;
    const browse = vi
      .spyOn(api, 'browseRequirements')
      .mockResolvedValueOnce({ items: [FOR_SELLER, SECOND], total: 2 })
      .mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
      .mockRejectedValueOnce(new Error('offline'));
    vi.spyOn(blocks, 'blockUser').mockResolvedValue(BLOCK);
    vi.spyOn(blocks, 'unblockUser').mockResolvedValue();
    renderAt(<BrowseRequirementsPage />);

    await user.click(await screen.findByRole('button', { name: /^Respond.*in Surat/ }));
    await user.type(screen.getByRole('textbox', { name: 'Your message' }), 'My long draft');
    await user.click(screen.getByRole('button', { name: /^Report or block.*in Goa/ }));
    await user.click(screen.getByRole('button', { name: /^Block the person who posted it.*in Goa/ }));
    await user.click(screen.getByRole('button', { name: /^Block: / }));
    await screen.findByRole('button', { name: 'Undo' });
    expect(screen.getByRole('textbox', { name: 'Your message' })).toHaveValue('My long draft');

    await waitFor(() => expect(browse).toHaveBeenCalledTimes(2));
    await act(async () => answer({ items: [SECOND], total: 1 }));
    expect(screen.queryByRole('heading', { name: /in Goa/ })).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Your message' })).toHaveValue('My long draft');

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('offline');
    expect(browse).toHaveBeenCalledTimes(3);
    expect(screen.getByRole('textbox', { name: 'Your message' })).toHaveValue('My long draft');
  });
});

test('leaving a changed requirement asks first, and stays on No', async () => {
  const user = userEvent.setup();
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  vi.spyOn(api, 'fetchMyRequirements').mockResolvedValue([MINE]);
  render(
    <RouterProvider
      router={createMemoryRouter(
        [
          { path: '/edit/:requirementId', element: <EditRequirementPage /> },
          { path: '/properties/requirements/mine', element: <p>My list</p> },
        ],
        { initialEntries: [`/edit/${MINE.id}`] },
      )}
    />,
  );

  await user.type(await screen.findByLabelText(/^City/), 'x');
  await user.click(screen.getByRole('link', { name: 'Back to my requirements' }));

  expect(confirm).toHaveBeenCalled();
  expect(screen.getByLabelText(/^City/)).toBeInTheDocument();
});

test('a new requirement comes back after a refresh, and not to anyone else once signed out', async () => {
  const user = userEvent.setup();
  signInAsBuyer();
  const first = renderAt(<PostRequirementPage />);
  await user.type(screen.getByLabelText(/^City/), 'Goa');
  first.unmount();

  const second = renderAt(<PostRequirementPage />);
  expect(screen.getByLabelText(/^City/)).toHaveValue('Goa');
  second.unmount();

  clearSession();
  renderAt(<PostRequirementPage />);
  expect(screen.getByLabelText(/^City/)).toHaveValue('');
  expect(sessionStorage.length).toBe(0);
});

