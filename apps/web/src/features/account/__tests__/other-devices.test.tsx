import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { OtherDevices } from '../components/OtherDevices';

const server = vi.fn<typeof fetch>();
const button = () => screen.getByRole('button', { name: 'Sign out of other devices' });

beforeEach(() => {
  server.mockReset().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', server);
});
afterEach(() => vi.unstubAllGlobals());

describe('Sign out of other devices', () => {
  it('asks the server at once and says it is done', async () => {
    const user = userEvent.setup();
    render(<OtherDevices />);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();

    await user.click(button());

    expect(server).toHaveBeenCalledWith(
      '/v1/auth/logout-others',
      expect.objectContaining({ method: 'POST', credentials: 'include' }),
    );
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Signed out everywhere else.'),
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('is busy until the answer comes', async () => {
    const user = userEvent.setup();
    server.mockReturnValue(new Promise(() => undefined));
    render(<OtherDevices />);

    await user.click(button());

    expect(screen.getByRole('button')).toBeDisabled();
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('says when it did not work, and can be tried again', async () => {
    const user = userEvent.setup();
    server.mockResolvedValueOnce(new Response(null, { status: 500 }));
    render(<OtherDevices />);

    await user.click(button());
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not sign out your other devices. Please try again.',
    );

    await user.click(button());
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Signed out everywhere else.'),
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
