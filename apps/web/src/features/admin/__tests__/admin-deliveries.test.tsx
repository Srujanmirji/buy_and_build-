import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminDelivery, AdminDeliveryPage } from '@buybuild/contracts/types';

vi.mock('../admin.api');
vi.mock('../../../shared/stores/session.store', () => ({
  getSession: () => ({
    user: { id: ME, name: 'Meera', phone: '', isOnboarded: true },
    role: 'admin',
  }),
}));

import { ApiError } from '../../../shared/api/problem';
import { fetchAdminDeliveries, markCollected, markDelivered } from '../admin.api';
import { DeliveriesView } from '../components/DeliveriesView';

const ME = '11111111-1111-4111-8111-111111111111';
const RAVI = '22222222-2222-4222-8222-222222222222';

const WAITING: AdminDelivery = {
  orderCode: 'BNB-2026-000001',
  status: 'confirmed',
  paidAt: '2026-12-01T10:00:00.000Z',
  sellerName: 'Dharwad Traders',
  deliveryPincode: '580021',
  deliverySlot: 'Tomorrow morning',
  totalPaise: 4_889_000,
  dispatchedAt: null,
  collectedBy: null,
};
const MINE: AdminDelivery = {
  ...WAITING,
  orderCode: 'BNB-2026-000002',
  status: 'dispatched',
  dispatchedAt: '2026-12-01T12:00:00.000Z',
  collectedBy: { id: ME, name: 'Meera', role: 'admin' },
};
const RAVIS: AdminDelivery = {
  ...MINE,
  orderCode: 'BNB-2026-000003',
  collectedBy: { id: RAVI, name: 'Ravi', role: 'driver' },
};

const pageOf = (items: AdminDelivery[], hasMore = false): AdminDeliveryPage => ({ items, hasMore });

function Where() {
  return <div data-testid="where">{useLocation().search}</div>;
}

function renderAt(search = '?tab=deliveries') {
  return render(
    <MemoryRouter initialEntries={[`/admin${search}`]}>
      <DeliveriesView />
      <Where />
    </MemoryRouter>,
  );
}

const row = async (code: string) => (await screen.findByText(code)).closest('li') as HTMLElement;

async function enterCode(card: HTMLElement, code: string) {
  fireEvent.click(
    within(card).getByRole('button', { name: /Delivered: enter the customer’s code/ }),
  );
  fireEvent.change(within(card).getByLabelText('Customer’s 6-digit code'), {
    target: { value: code },
  });
  fireEvent.click(within(card).getByRole('button', { name: 'Confirm delivered' }));
}

describe('DeliveriesView', () => {
  beforeEach(() => {
    vi.mocked(fetchAdminDeliveries).mockReset();
    vi.mocked(markCollected).mockReset();
    vi.mocked(markDelivered).mockReset();
  });

  it('shows a loading state, then each order with who has it', async () => {
    let finish: (page: AdminDeliveryPage) => void = () => undefined;
    vi.mocked(fetchAdminDeliveries).mockReturnValue(new Promise((done) => (finish = done)));
    renderAt();

    expect(screen.getByRole('status')).toHaveTextContent('Loading deliveries');
    finish(pageOf([WAITING, MINE, RAVIS]));

    const waiting = await row(WAITING.orderCode);
    expect(waiting).toHaveTextContent('Dharwad Traders');
    expect(waiting).toHaveTextContent('580021');
    expect(waiting).toHaveTextContent('₹48,890');
    expect(within(waiting).getByRole('button', { name: 'Mark collected' })).toBeInTheDocument();
    expect(fetchAdminDeliveries).toHaveBeenCalledWith({ view: 'open', offset: 0 });
  });

  it('Delivered is offered only on what I collected; someone else’s row says who has it', async () => {
    vi.mocked(fetchAdminDeliveries).mockResolvedValue(pageOf([MINE, RAVIS]));
    renderAt();

    const mine = await row(MINE.orderCode);
    expect(
      within(mine).getByRole('button', { name: /Delivered: enter the customer’s code/ }),
    ).toBeInTheDocument();

    const ravis = await row(RAVIS.orderCode);
    expect(ravis).toHaveTextContent('Collected by Ravi (driver)');
    expect(within(ravis).queryAllByRole('button')).toHaveLength(0);
  });

  it('says so when nothing is waiting, and when loading fails it can try again', async () => {
    vi.mocked(fetchAdminDeliveries)
      .mockRejectedValueOnce(new Error('Could not load deliveries.'))
      .mockResolvedValueOnce(pageOf([]));
    renderAt();

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load deliveries.');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('No paid order is waiting for delivery.')).toBeInTheDocument();
  });

  it('the returns view lists orders refunded while out, with no actions', async () => {
    vi.mocked(fetchAdminDeliveries).mockResolvedValue(
      pageOf([
        { ...RAVIS, status: 'cancelled' },
        { ...MINE, status: 'cancelled' },
        { ...WAITING, orderCode: 'BNB-2026-000004', status: 'cancelled', collectedBy: null },
      ]),
    );
    renderAt('?tab=deliveries&view=returns');

    const out = await row(RAVIS.orderCode);
    expect(out).toHaveTextContent('Collected by Ravi (driver)');
    expect(screen.getByTestId('deliveries').querySelectorAll('li button')).toHaveLength(0);
    expect(fetchAdminDeliveries).toHaveBeenCalledWith({ view: 'returns', offset: 0 });
  });

  it('switching to returns goes in the URL and starts at the first page', async () => {
    vi.mocked(fetchAdminDeliveries).mockResolvedValue(pageOf([WAITING]));
    renderAt('?tab=deliveries&offset=25');
    await row(WAITING.orderCode);

    fireEvent.click(screen.getByRole('button', { name: 'Refunded while out: return to seller' }));

    const where = new URLSearchParams(screen.getByTestId('where').textContent ?? '');
    expect(where.get('view')).toBe('returns');
    expect(where.get('offset')).toBeNull();
    expect(where.get('tab')).toBe('deliveries');
  });

  it('Mark collected refreshes the list, and the order then shows I have it', async () => {
    vi.mocked(fetchAdminDeliveries)
      .mockResolvedValueOnce(pageOf([WAITING]))
      .mockResolvedValue(pageOf([{ ...MINE, orderCode: WAITING.orderCode }]));
    vi.mocked(markCollected).mockResolvedValue(undefined);
    renderAt();

    fireEvent.click(
      within(await row(WAITING.orderCode)).getByRole('button', { name: 'Mark collected' }),
    );

    expect(markCollected).toHaveBeenCalledWith(WAITING.orderCode);
    const card = await row(WAITING.orderCode);
    expect(
      await within(card).findByRole('button', { name: /Delivered: enter the customer’s code/ }),
    ).toBeInTheDocument();
  });

  it('taken by someone else first: the message stays on the row after the refresh', async () => {
    vi.mocked(fetchAdminDeliveries)
      .mockResolvedValueOnce(pageOf([WAITING]))
      .mockResolvedValue(pageOf([{ ...RAVIS, orderCode: WAITING.orderCode }]));
    vi.mocked(markCollected).mockRejectedValue(
      new ApiError(409, 'Another driver has already taken that one.'),
    );
    renderAt();

    fireEvent.click(
      within(await row(WAITING.orderCode)).getByRole('button', { name: 'Mark collected' }),
    );

    await waitFor(() => expect(fetchAdminDeliveries).toHaveBeenCalledTimes(2));
    const card = await row(WAITING.orderCode);
    await waitFor(() => expect(card).toHaveTextContent('Collected by Ravi (driver)'));
    expect(within(card).getByRole('alert')).toHaveTextContent(
      'Another driver has already taken that one.',
    );
    // The pressed button is gone; focus stays on this row's message, not the page.
    await waitFor(() => expect(within(card).getByRole('alert')).toHaveFocus());
  });

  it('a wrong code and a locked code each show on the row, and nothing is refreshed', async () => {
    vi.mocked(fetchAdminDeliveries).mockResolvedValue(pageOf([MINE]));
    vi.mocked(markDelivered)
      .mockRejectedValueOnce(new ApiError(400, 'That code does not match this order.'))
      .mockRejectedValueOnce(
        new ApiError(
          429,
          'Too many wrong codes for this order. Try again in an hour, or call the office.',
        ),
      );
    renderAt();

    const card = await row(MINE.orderCode);
    await enterCode(card, '111111');
    expect(await within(card).findByRole('alert')).toHaveTextContent(
      'That code does not match this order.',
    );
    expect(markDelivered).toHaveBeenCalledWith(MINE.orderCode, '111111');

    fireEvent.change(within(card).getByLabelText('Customer’s 6-digit code'), {
      target: { value: '222222' },
    });
    fireEvent.click(within(card).getByRole('button', { name: 'Confirm delivered' }));
    await waitFor(() =>
      expect(within(card).getByRole('alert')).toHaveTextContent('Too many wrong codes'),
    );
    expect(fetchAdminDeliveries).toHaveBeenCalledTimes(1);
  });

  it('a delivered order leaves the list, and the office is told', async () => {
    vi.mocked(fetchAdminDeliveries)
      .mockResolvedValueOnce(pageOf([MINE]))
      .mockResolvedValue(pageOf([]));
    vi.mocked(markDelivered).mockResolvedValue(undefined);
    renderAt();

    await enterCode(await row(MINE.orderCode), '482913');

    expect(await screen.findByText(`${MINE.orderCode} delivered.`)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText(MINE.orderCode)).toBeNull());
  });

  it('refunded before handover: the server’s message stays on screen after the order leaves the list', async () => {
    vi.mocked(fetchAdminDeliveries)
      .mockResolvedValueOnce(pageOf([MINE]))
      .mockResolvedValue(pageOf([]));
    const refused =
      'This order’s payment was refunded or is not complete. Do not hand it over — call the office.';
    vi.mocked(markDelivered).mockRejectedValue(new ApiError(409, refused));
    renderAt();

    await enterCode(await row(MINE.orderCode), '482913');

    await waitFor(() => expect(fetchAdminDeliveries).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole('alert')).toHaveTextContent(`${MINE.orderCode}: ${refused}`);
  });

  it('trying again clears the earlier message', async () => {
    vi.mocked(fetchAdminDeliveries)
      .mockResolvedValueOnce(pageOf([WAITING]))
      .mockResolvedValue(pageOf([{ ...MINE, orderCode: WAITING.orderCode }]));
    vi.mocked(markCollected)
      .mockRejectedValueOnce(new Error('Could not mark this order collected.'))
      .mockResolvedValueOnce(undefined);
    renderAt();

    const card = await row(WAITING.orderCode);
    fireEvent.click(within(card).getByRole('button', { name: 'Mark collected' }));
    expect(await within(card).findByRole('alert')).toHaveTextContent(
      'Could not mark this order collected.',
    );
    fireEvent.click(within(card).getByRole('button', { name: 'Mark collected' }));

    await screen.findByText(`${WAITING.orderCode} marked collected by you.`);
    expect(within(await row(WAITING.orderCode)).queryByRole('alert')).toBeNull();

    // The next action clears the last success.
    vi.mocked(markDelivered).mockRejectedValue(
      new ApiError(400, 'That code does not match this order.'),
    );
    await enterCode(await row(WAITING.orderCode), '111111');
    await screen.findByText('That code does not match this order.');
    expect(screen.queryByText(`${WAITING.orderCode} marked collected by you.`)).toBeNull();
  });

  it('a refresh that answers late does not replace the view the admin moved to', async () => {
    let lateOpen: (page: AdminDeliveryPage) => void = () => undefined;
    const RETURNED = { ...RAVIS, orderCode: 'BNB-2026-000007', status: 'cancelled' as const };
    vi.mocked(fetchAdminDeliveries)
      .mockResolvedValueOnce(pageOf([WAITING]))
      .mockReturnValueOnce(new Promise((done) => (lateOpen = done)))
      .mockResolvedValueOnce(pageOf([RETURNED]));
    vi.mocked(markCollected).mockResolvedValue(undefined);
    renderAt();

    fireEvent.click(
      within(await row(WAITING.orderCode)).getByRole('button', { name: 'Mark collected' }),
    );
    await waitFor(() => expect(fetchAdminDeliveries).toHaveBeenCalledTimes(2));
    fireEvent.click(screen.getByRole('button', { name: 'Refunded while out: return to seller' }));
    await row(RETURNED.orderCode);
    lateOpen(pageOf([{ ...MINE, orderCode: WAITING.orderCode }]));

    await new Promise((settle) => setTimeout(settle, 0));
    expect(screen.queryByText(WAITING.orderCode)).toBeNull();
    expect(screen.getByText(RETURNED.orderCode)).toBeInTheDocument();
  });

  it('an action that finishes after the admin moved on leaves the new view alone', async () => {
    let finish: () => void = () => undefined;
    vi.mocked(fetchAdminDeliveries)
      .mockResolvedValueOnce(pageOf([WAITING]))
      .mockResolvedValue(pageOf([{ ...RAVIS, orderCode: 'BNB-2026-000007', status: 'cancelled' }]));
    vi.mocked(markCollected).mockReturnValue(
      new Promise((done) => (finish = () => done(undefined))),
    );
    renderAt();

    fireEvent.click(
      within(await row(WAITING.orderCode)).getByRole('button', { name: 'Mark collected' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Refunded while out: return to seller' }));
    await row('BNB-2026-000007');
    finish();

    await new Promise((settle) => setTimeout(settle, 0));
    expect(screen.queryByText(`${WAITING.orderCode} marked collected by you.`)).toBeNull();
    expect(fetchAdminDeliveries).toHaveBeenCalledTimes(2);
  });

  it('a refusal that arrives after the admin moved on is not shown on the new view', async () => {
    let refuse: () => void = () => undefined;
    vi.mocked(fetchAdminDeliveries)
      .mockResolvedValueOnce(pageOf([WAITING]))
      .mockResolvedValue(pageOf([{ ...RAVIS, orderCode: 'BNB-2026-000007', status: 'cancelled' }]));
    vi.mocked(markCollected).mockReturnValue(
      new Promise(
        (_, fail) =>
          (refuse = () => fail(new ApiError(409, 'Another driver has already taken that one.'))),
      ),
    );
    renderAt();

    fireEvent.click(
      within(await row(WAITING.orderCode)).getByRole('button', { name: 'Mark collected' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Refunded while out: return to seller' }));
    await row('BNB-2026-000007');
    refuse();

    await new Promise((settle) => setTimeout(settle, 0));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('an older refresh that fails late does not put a failure over a newer list', async () => {
    let failLate: () => void = () => undefined;
    vi.mocked(fetchAdminDeliveries)
      .mockResolvedValueOnce(pageOf([WAITING, { ...WAITING, orderCode: 'BNB-2026-000009' }]))
      .mockReturnValueOnce(
        new Promise((_, fail) => (failLate = () => fail(new Error('Could not load deliveries.')))),
      )
      .mockResolvedValue(pageOf([MINE]));
    vi.mocked(markCollected).mockResolvedValue(undefined);
    renderAt();

    fireEvent.click(
      within(await row(WAITING.orderCode)).getByRole('button', { name: 'Mark collected' }),
    );
    await waitFor(() => expect(fetchAdminDeliveries).toHaveBeenCalledTimes(2));
    fireEvent.click(
      within(await row('BNB-2026-000009')).getByRole('button', { name: 'Mark collected' }),
    );
    await row(MINE.orderCode);
    failLate();

    await new Promise((settle) => setTimeout(settle, 0));
    expect(screen.queryByText('Could not load deliveries.')).toBeNull();
  });

  it('a refresh that fails, then one that works, leaves no failure on screen', async () => {
    vi.mocked(fetchAdminDeliveries)
      .mockResolvedValueOnce(pageOf([WAITING, { ...WAITING, orderCode: 'BNB-2026-000009' }]))
      .mockRejectedValueOnce(new Error('Could not load deliveries.'))
      .mockResolvedValue(pageOf([MINE]));
    vi.mocked(markCollected).mockResolvedValue(undefined);
    renderAt();

    fireEvent.click(
      within(await row(WAITING.orderCode)).getByRole('button', { name: 'Mark collected' }),
    );
    await screen.findByText('Could not load deliveries.');
    fireEvent.click(
      within(await row('BNB-2026-000009')).getByRole('button', { name: 'Mark collected' }),
    );

    await row(MINE.orderCode);
    expect(screen.queryByText('Could not load deliveries.')).toBeNull();
  });

  it('a code of other than six digits is not sent', async () => {
    vi.mocked(fetchAdminDeliveries).mockResolvedValue(pageOf([MINE]));
    renderAt();

    await enterCode(await row(MINE.orderCode), '12ab');

    expect(screen.getByRole('button', { name: 'Confirm delivered' })).toHaveAccessibleDescription(
      'Enter all 6 digits to confirm.',
    );
    expect(markDelivered).not.toHaveBeenCalled();
  });
});
