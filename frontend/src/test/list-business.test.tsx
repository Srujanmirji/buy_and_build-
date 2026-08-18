import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { ListYourBusinessPage } from '../features/services/ListYourBusinessPage';

vi.mock('../features/services/providers.search', () => ({
  listProvider: vi.fn(),
  searchProviders: vi.fn(),
}));

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/Business name/i), 'Deshpande Electricals');
  await user.type(screen.getByLabelText(/Area you work from/i), 'Vidyanagar');
}

describe('Listing your business', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('sends what the tradesperson typed, and nothing they could lie about', async () => {
    // The failure this guards: a form that could claim a verified badge or a
    // rating nobody gave.
    const user = userEvent.setup();
    const { listProvider } = await import('../features/services/providers.search');
    vi.mocked(listProvider).mockResolvedValue({ listingCode: 'SRV-2026-000001' } as never);

    render(
      <MemoryRouter>
        <ListYourBusinessPage />
      </MemoryRouter>,
    );
    await fill(user);
    await user.click(screen.getByRole('button', { name: /List my business/i }));

    await waitFor(() => expect(vi.mocked(listProvider)).toHaveBeenCalled());
    const body = vi.mocked(listProvider).mock.calls[0]?.[0] ?? {};
    expect(body.businessName).toBe('Deshpande Electricals');
    expect('isVerified' in body).toBe(false);
    expect('ratingCount' in body).toBe(false);
    expect('listingCode' in body).toBe(false);
  });

  it('will not submit without the fields a customer needs', async () => {
    const user = userEvent.setup();
    const { listProvider } = await import('../features/services/providers.search');

    render(
      <MemoryRouter>
        <ListYourBusinessPage />
      </MemoryRouter>,
    );
    await user.click(screen.getByRole('button', { name: /List my business/i }));

    expect(await screen.findByText(/Enter the name customers will see/i)).toBeInTheDocument();
    expect(vi.mocked(listProvider)).not.toHaveBeenCalled();
  });

  it('says why a listing was refused rather than failing silently', async () => {
    const user = userEvent.setup();
    const { listProvider } = await import('../features/services/providers.search');
    vi.mocked(listProvider).mockRejectedValue(
      new Error('You already list a business in this trade (SRV-2026-000001)'),
    );

    render(
      <MemoryRouter>
        <ListYourBusinessPage />
      </MemoryRouter>,
    );
    await fill(user);
    await user.click(screen.getByRole('button', { name: /List my business/i }));

    expect(await screen.findByTestId('list-business-error')).toHaveTextContent(
      /already list a business in this trade/i,
    );
  });

  it('does not promise verification in exchange for filling the form', async () => {
    render(
      <MemoryRouter>
        <ListYourBusinessPage />
      </MemoryRouter>,
    );

    expect(screen.getByText(/verified badge is a separate check/i)).toBeInTheDocument();
  });
});
