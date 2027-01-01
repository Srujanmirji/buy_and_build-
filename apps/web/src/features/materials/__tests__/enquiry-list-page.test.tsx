import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';

import { EnquiryListPage } from '../routes/EnquiryListPage';
import { readEnquiryList, writeEnquiryList } from '../enquiry-list';
import { fetchCataloguePage } from '../../../shared/api/orders.api';
import { sendMaterialEnquiryList } from '../../../shared/api/marketplace.api';
import { UNANSWERED_MESSAGE } from '../../../shared/api/api-origin';
import { ApiError } from '../../../shared/api/problem';
import { setStoredPlace, DEFAULT_PLACE } from '../../../shared/stores/location.store';
import { clearSession } from '../../../shared/stores/session.store';
import { signInAsAdmin, signInAsBuyer } from '../../../test/sessionTestUtils';

vi.mock('../../../shared/lib/materials-ordering', () => ({ MATERIALS_ORDERING: false }));
vi.mock('../../../shared/api/orders.api', () => ({ fetchCataloguePage: vi.fn() }));
vi.mock('../../../shared/api/marketplace.api', () => ({ sendMaterialEnquiryList: vi.fn() }));
vi.mock('../../../shared/api/geo.api', () => ({ lookupPincode: vi.fn() }));
const signingIn = vi.hoisted(() => ({ as: {} as { id?: string } }));
// The sign-in itself is tested with its own component: here it signs in at once.
vi.mock('../../../shared/components/SignInDialog', () => ({
  SignInDialog: ({ isOpen, onSignedIn }: { isOpen: boolean; onSignedIn: () => void }) =>
    isOpen ? (
      <button
        type="button"
        onClick={() => {
          signInAsBuyer(signingIn.as);
          onSignedIn();
        }}
      >
        Finish signing in
      </button>
    ) : null,
}));

const row = (
  skuCode: string,
  name: string,
  sellerId: string | null,
  sellerName: string | null,
  inStock = true,
) => ({
  skuCode,
  name,
  unit: 'bag',
  category: 'cement',
  sellerId,
  sellerName,
  inStock,
  priceRange: { lowPaise: 38500, highPaise: 41000 },
});

const A = 'shop-a';
const B = 'shop-b';
const ROWS = [
  row('CEM', 'UltraTech PPC', A, 'Anand Traders'),
  row('CEM', 'UltraTech PPC', B, 'Bharat Mart'),
  row('TMT', 'TMT Bar', A, 'Anand Traders', false),
  row('SAND', 'River sand', null, null),
];

const answer = (items: unknown[]) =>
  ({ items, total: items.length, cardTotal: items.length }) as never;
const show = () =>
  render(
    <MemoryRouter initialEntries={['/materials/list']}>
      <Routes>
        <Route path="/materials/list" element={<EnquiryListPage />} />
        <Route path="/materials" element={<p>Materials shelf</p>} />
      </Routes>
    </MemoryRouter>,
  );
const list = (...codes: string[]) =>
  writeEnquiryList(codes.map((skuCode) => ({ skuCode, quantity: null })));
const box = (name: string) => screen.getByLabelText(new RegExp(`How many bags of ${name}`));
const sendButton = () => screen.findByRole('button', { name: /^(Sign in and send|Send)( to|$)/ });

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  signingIn.as = {};
  setStoredPlace({ ...DEFAULT_PLACE });
  vi.mocked(fetchCataloguePage).mockResolvedValue(answer(ROWS));
  vi.mocked(sendMaterialEnquiryList).mockResolvedValue({
    shops: [
      { sellerId: A, businessName: 'Anand Traders', sent: ['CEM', 'TMT'], alreadyAsked: [] },
      { sellerId: B, businessName: 'Bharat Mart', sent: [], alreadyAsked: ['CEM'] },
    ],
    unavailable: [],
    soldByNone: ['SAND'],
  });
});
afterEach(() => clearSession());

describe('your list', () => {
  it('says it is empty, and asks the catalogue nothing', async () => {
    show();
    expect(await screen.findByText('Your list is empty')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse materials' })).toHaveAttribute(
      'href',
      '/materials',
    );
    expect(fetchCataloguePage).not.toHaveBeenCalled();
  });

  it('shows loading, then each product and the shops that sell something listed', async () => {
    list('CEM', 'TMT', 'SAND', 'GONE');
    show();
    expect(screen.getAllByRole('status', { name: 'Loading your list' }).length).toBeGreaterThan(0);

    expect(await screen.findByRole('checkbox', { name: /Anand Traders/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /Bharat Mart/ })).toBeChecked();
    expect(screen.getByText('Sells 2 of your 3 items. 1 is out of stock now.')).toBeInTheDocument();
    expect(screen.getByText('No shop near 580020 sells this yet')).toBeInTheDocument();
    expect(screen.getByText(/GONE: no longer listed/)).toBeInTheDocument();
    expect(screen.getByText(/go to Anand Traders and Bharat Mart\./)).toBeInTheDocument();
    expect(screen.getByText('Nobody you picked sells: River sand.')).toBeInTheDocument();
    expect(fetchCataloguePage).toHaveBeenCalledWith({
      pincode: '580020',
      codes: ['CEM', 'GONE', 'SAND', 'TMT'],
    });
  });

  it('asks how many cans, not how many can', async () => {
    vi.mocked(fetchCataloguePage).mockResolvedValue(
      answer([{ ...row('ADMIX', 'Grout admixture', A, 'Anand Traders'), unit: 'can' }]),
    );
    list('ADMIX');
    show();
    expect(await screen.findByLabelText(/How many cans of Grout admixture/)).toBeInTheDocument();
  });

  it('keeps the list and offers Try again when it cannot be read', async () => {
    const user = userEvent.setup();
    vi.mocked(fetchCataloguePage).mockRejectedValueOnce(
      new Error('Could not load the materials catalogue.'),
    );
    list('CEM');
    show();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your list is still saved on this device.',
    );
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('checkbox', { name: /Anand Traders/ })).toBeInTheDocument();
  });

  it('asks for a pincode before showing shops to somebody who never chose a place', async () => {
    localStorage.clear();
    list('CEM');
    show();
    expect(await screen.findByText(/Enter your pincode to see the shops/)).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /send/i })).not.toBeInTheDocument();
  });

  it('changes a quantity with the buttons and the box', async () => {
    const user = userEvent.setup();
    list('CEM');
    show();
    await screen.findByRole('checkbox', { name: /Anand/ });
    await user.click(screen.getByRole('button', { name: 'One more of UltraTech PPC' }));
    expect(readEnquiryList()[0]?.quantity).toBe(1);
    await user.type(box('UltraTech PPC'), '2');
    expect(readEnquiryList()[0]?.quantity).toBe(12);
    await user.clear(box('UltraTech PPC'));
    expect(readEnquiryList()[0]?.quantity).toBeNull();
  });

  it('keeps focus on the minus button when there is nothing left to take off', async () => {
    const user = userEvent.setup();
    writeEnquiryList([{ skuCode: 'CEM', quantity: 1 }]);
    show();
    const minus = await screen.findByRole('button', { name: 'One fewer of UltraTech PPC' });
    await user.click(minus);
    expect(readEnquiryList()[0]?.quantity).toBeNull();
    expect(minus).toHaveFocus();
    expect(minus).toHaveAttribute('aria-disabled', 'true');
    expect(minus).not.toBeDisabled();
  });

  it('takes focus to Undo again when a second product of the same name goes', async () => {
    const user = userEvent.setup();
    vi.mocked(fetchCataloguePage).mockResolvedValue(
      answer([
        row('CEM', 'TMT Bar', A, 'Anand Traders'),
        row('TMT', 'TMT Bar', A, 'Anand Traders'),
        row('SAND', 'River sand', A, 'Anand Traders'),
      ]),
    );
    list('CEM', 'TMT', 'SAND');
    show();
    const remove = () => screen.getAllByRole('button', { name: 'Remove TMT Bar from your list' });
    await screen.findByRole('checkbox', { name: /Anand/ });
    await user.click(remove()[0]!);
    await user.click(remove()[0]!);
    expect(screen.getByRole('button', { name: 'Undo' })).toHaveFocus();
  });

  it('takes focus to a quantity that is not a number, and sends nothing', async () => {
    signInAsBuyer();
    const user = userEvent.setup();
    list('CEM');
    show();
    await screen.findByRole('checkbox', { name: /Anand/ });
    await user.type(box('UltraTech PPC'), 'ten');
    await user.click(await sendButton());
    expect(box('UltraTech PPC')).toHaveFocus();
    expect(box('UltraTech PPC')).toHaveAttribute('aria-invalid', 'true');
    expect(sendMaterialEnquiryList).not.toHaveBeenCalled();
  });

  it('does not send when Enter is pressed in a quantity box', async () => {
    signInAsBuyer();
    const user = userEvent.setup();
    list('CEM');
    show();
    await screen.findByRole('checkbox', { name: /Anand/ });
    await user.type(box('UltraTech PPC'), '5{Enter}');
    expect(readEnquiryList()[0]?.quantity).toBe(5);
    expect(sendMaterialEnquiryList).not.toHaveBeenCalled();
  });

  it('does not send when Enter is pressed on a shop', async () => {
    signInAsBuyer();
    const user = userEvent.setup();
    list('CEM');
    show();
    (await screen.findByRole('checkbox', { name: /Anand/ })).focus();
    await user.keyboard('{Enter}');
    expect(sendMaterialEnquiryList).not.toHaveBeenCalled();
  });

  it('brings back what Remove and Clear took off', async () => {
    const user = userEvent.setup();
    list('CEM', 'TMT');
    show();
    await screen.findByRole('checkbox', { name: /Anand/ });
    await user.click(screen.getByRole('button', { name: 'Remove TMT Bar from your list' }));
    expect(readEnquiryList()).toHaveLength(1);
    const undo = screen.getByRole('button', { name: 'Undo' });
    expect(undo).toHaveFocus();
    await user.click(undo);
    expect(readEnquiryList()).toHaveLength(2);

    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(await screen.findByText('Your list is empty')).toBeInTheDocument();
    expect(screen.getByText('Your list is cleared.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(readEnquiryList()).toHaveLength(2);
  });

  it('brings back the ticks with what Remove and Clear took off', async () => {
    const user = userEvent.setup();
    const C = 'shop-c';
    vi.mocked(fetchCataloguePage).mockImplementation(({ codes = [] } = {}) =>
      Promise.resolve(
        answer(
          [
            ...ROWS.slice(0, 2),
            row('SAND', 'River sand', B, 'Bharat Mart'),
            row('TMT', 'TMT Bar', C, 'Chetan Steel'),
          ].filter((offer) => codes.includes(offer.skuCode)),
        ),
      ),
    );
    const ticked = (name: RegExp) => screen.queryByRole('checkbox', { name, checked: true });
    list('CEM', 'TMT', 'SAND');
    show();
    await user.click(await screen.findByRole('checkbox', { name: /Anand/ }));

    // Chetan sells only the removed product; Anand was unticked by hand.
    await user.click(screen.getByRole('button', { name: 'Remove TMT Bar from your list' }));
    await waitFor(() => expect(screen.queryByRole('checkbox', { name: /Chetan/ })).toBeNull());
    // A choice made after the removal is not undone with it.
    await user.click(screen.getByRole('checkbox', { name: /Bharat/ }));
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(ticked(/Chetan/)).toBeInTheDocument());
    expect(ticked(/Anand/)).toBeNull();
    expect(ticked(/Bharat/)).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Clear' }));
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(ticked(/Chetan/)).toBeInTheDocument());
    expect(ticked(/Anand/)).toBeNull();
    expect(ticked(/Bharat/)).toBeNull();
  });

  it('drops Undo when the account signs out', async () => {
    signInAsBuyer();
    const user = userEvent.setup();
    list('CEM', 'TMT');
    show();
    await screen.findByRole('checkbox', { name: /Anand/ });
    await user.click(screen.getByRole('button', { name: 'Remove TMT Bar from your list' }));
    act(() => clearSession());
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
  });

  it('disables Send, and says why, when no shop is ticked', async () => {
    const user = userEvent.setup();
    list('CEM');
    show();
    await user.click(await screen.findByRole('checkbox', { name: /Anand/ }));
    await user.click(screen.getByRole('checkbox', { name: /Bharat/ }));
    expect(await sendButton()).toBeDisabled();
    expect(await sendButton()).toHaveAccessibleDescription(
      'Pick at least one shop to send your list.',
    );
  });

  it('shows eight shops, keeps to five ticked, and says how to pick another', async () => {
    const user = userEvent.setup();
    vi.mocked(fetchCataloguePage).mockResolvedValue(
      answer(
        Array.from({ length: 10 }, (_, n) => row('CEM', 'UltraTech PPC', `s${n}`, `Shop ${n}`)),
      ),
    );
    list('CEM');
    show();
    expect(await screen.findAllByRole('checkbox')).toHaveLength(8);
    expect(screen.getByRole('checkbox', { name: /Shop 5/ })).toBeDisabled();
    expect(screen.getByRole('group')).toHaveAccessibleDescription(
      '5 picked. Untick one to pick another.',
    );
    await user.click(screen.getByRole('button', { name: 'Show all 10 shops' }));
    expect(screen.getAllByRole('checkbox')).toHaveLength(10);
  });

  it('says so when no shop here sells any of it', async () => {
    vi.mocked(fetchCataloguePage).mockResolvedValue(
      answer([row('SAND', 'River sand', null, null)]),
    );
    list('SAND');
    show();
    expect(
      await screen.findByText(/No shop near 580020 sells anything on your list yet/),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /send/i })).not.toBeInTheDocument();
  });

  it('sends once, says who has it, and keeps what nobody was sent', async () => {
    signInAsBuyer();
    const user = userEvent.setup();
    writeEnquiryList([
      { skuCode: 'CEM', quantity: 50 },
      { skuCode: 'TMT', quantity: null },
      { skuCode: 'SAND', quantity: null },
      { skuCode: 'GONE', quantity: null },
    ]);
    show();
    await user.type(await screen.findByLabelText(/Anything else/), ' By Friday ');
    await user.click(await screen.findByRole('button', { name: 'Send to 2 shops' }));

    expect(sendMaterialEnquiryList).toHaveBeenCalledTimes(1);
    expect(sendMaterialEnquiryList).toHaveBeenCalledWith({
      pincode: '580020',
      sellerIds: [A, B],
      items: [{ skuCode: 'CEM', quantity: 50 }, { skuCode: 'TMT' }, { skuCode: 'SAND' }],
      message: 'By Friday',
    });
    expect(await screen.findByRole('heading', { name: 'Sent' })).toHaveFocus();
    expect(screen.getByText(/UltraTech PPC and TMT Bar\./)).toBeInTheDocument();
    expect(screen.getByText(/You asked about 1 of these in the last 7 days\./)).toBeInTheDocument();
    expect(screen.getByText('Nobody you picked sells: River sand.')).toBeInTheDocument();
    expect(screen.getByText('2 products are still on your list.')).toBeInTheDocument();
    expect(screen.getByText('Your list was sent to 1 shop.')).toBeInTheDocument();
    expect(readEnquiryList().map((item) => item.skuCode)).toEqual(['SAND', 'GONE']);
  });

  it('names a shop that cannot take it, without a reason', async () => {
    signInAsBuyer();
    const user = userEvent.setup();
    vi.mocked(sendMaterialEnquiryList).mockResolvedValue({
      shops: [],
      unavailable: [A],
      soldByNone: ['CEM'],
    });
    list('CEM');
    show();
    await user.click(await screen.findByRole('button', { name: 'Send to 2 shops' }));
    expect(await screen.findByText("Anand Traders can't take this enquiry.")).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Nothing new was sent' })).toHaveFocus();
    // The shop left out does sell it, so nothing says that nobody does.
    expect(screen.getByText('Not sent to any shop: UltraTech PPC.')).toBeInTheDocument();
    expect(screen.queryByText(/Nobody you picked sells/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to your list' }));
    expect(await screen.findByRole('checkbox', { name: /Anand/ })).not.toBeChecked();
  });

  it('says it is sending, then shows a refusal and keeps the list', async () => {
    signInAsBuyer();
    const user = userEvent.setup();
    let refuse: (error: Error) => void = () => undefined;
    vi.mocked(sendMaterialEnquiryList).mockReturnValue(
      new Promise((_, reject) => (refuse = reject)),
    );
    list('CEM');
    show();
    await user.click(await screen.findByRole('button', { name: 'Send to 2 shops' }));
    expect(screen.getByRole('button', { name: 'Sending…' })).toBeDisabled();
    refuse(new ApiError(409, 'Too many', 'ENQUIRY_DAILY_LIMIT'));
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        'You can ask 20 shops a day, and you have reached that. Try again tomorrow. Your list is saved.',
      ),
    );
    expect(readEnquiryList()).toHaveLength(1);
  });

  it('says it is safe to send again when no answer came back', async () => {
    signInAsBuyer();
    const user = userEvent.setup();
    vi.mocked(sendMaterialEnquiryList).mockRejectedValue(new Error(UNANSWERED_MESSAGE));
    list('CEM');
    show();
    await user.click(await screen.findByRole('button', { name: 'Send to 2 shops' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No answer came back. You can send again: no shop gets the same enquiry twice.',
    );
    expect(readEnquiryList()).toHaveLength(1);
  });

  it('signs a visitor in and then sends what was ticked and typed', async () => {
    const user = userEvent.setup();
    writeEnquiryList([{ skuCode: 'CEM', quantity: 50 }]);
    show();
    await user.click(await screen.findByRole('checkbox', { name: /Bharat/ }));
    await user.type(screen.getByLabelText(/Anything else/), 'By Friday');
    await user.click(screen.getByRole('button', { name: 'Sign in and send to 1 shop' }));
    expect(sendMaterialEnquiryList).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Finish signing in' }));
    await waitFor(() => expect(sendMaterialEnquiryList).toHaveBeenCalledTimes(1));
    expect(sendMaterialEnquiryList).toHaveBeenCalledWith({
      pincode: '580020',
      sellerIds: [A],
      items: [{ skuCode: 'CEM', quantity: 50 }],
      message: 'By Friday',
    });
  });

  it('sends nothing when somebody else signs in after a session expired', async () => {
    signInAsBuyer();
    clearSession({ keepSellerDraft: true });
    setStoredPlace({ ...DEFAULT_PLACE });
    signingIn.as = { id: 'user-other' };
    const user = userEvent.setup();
    list('CEM');
    show();
    await user.click(await screen.findByRole('button', { name: 'Sign in and send to 2 shops' }));
    await user.click(screen.getByRole('button', { name: 'Finish signing in' }));
    expect(await screen.findByText('Your list is empty')).toBeInTheDocument();
    expect(sendMaterialEnquiryList).not.toHaveBeenCalled();
  });

  it('sends nothing by itself when the place changed while signing in', async () => {
    const user = userEvent.setup();
    list('CEM');
    show();
    await user.click(await screen.findByRole('button', { name: 'Sign in and send to 2 shops' }));
    act(() => setStoredPlace({ ...DEFAULT_PLACE, pincode: '560001' }));
    // The new place's shops are on screen and ticked before sign-in ends.
    await screen.findByRole('button', { name: 'Sign in and send to 2 shops' });
    await user.click(screen.getByRole('button', { name: 'Finish signing in' }));
    expect(
      await screen.findByText('Your place changed. Check the shops, then send.'),
    ).toBeInTheDocument();
    expect(sendMaterialEnquiryList).not.toHaveBeenCalled();
  });

  it('sends nothing by itself when the ticks changed while signing in', async () => {
    const user = userEvent.setup();
    list('CEM');
    show();
    await user.click(await screen.findByRole('checkbox', { name: /Bharat/ }));
    await user.click(screen.getByRole('button', { name: 'Sign in and send to 1 shop' }));
    // Away and back again: the ticks are worked out afresh.
    act(() => setStoredPlace({ ...DEFAULT_PLACE, pincode: '560001' }));
    await screen.findByRole('button', { name: 'Sign in and send to 2 shops' });
    act(() => setStoredPlace({ ...DEFAULT_PLACE }));
    await screen.findByRole('button', { name: 'Sign in and send to 2 shops' });
    await user.click(screen.getByRole('button', { name: 'Finish signing in' }));
    expect(
      await screen.findByText('The ticked shops changed. Check them, then send.'),
    ).toBeInTheDocument();
    expect(sendMaterialEnquiryList).not.toHaveBeenCalled();
  });

  it('sends an admin, who has the cart, back to the shelf', async () => {
    signInAsAdmin();
    list('CEM');
    show();
    expect(await screen.findByText('Materials shelf')).toBeInTheDocument();
  });
});
