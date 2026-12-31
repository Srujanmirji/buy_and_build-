import { afterEach, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { createMemoryRouter, Link, RouterProvider } from 'react-router';
import { Modal } from '@buybuild/ui/Modal';
import { AppShell } from '../app/layouts/AppShell';
import { PropertyLayout } from '../features/properties/routes/PropertyLayout';
import { RouteErrorBoundary } from '../shared/components/RouteErrorBoundary';
import * as reportError from '../shared/api/report-error';
import { SLOW_MESSAGE } from '../shared/api/api-origin';

afterEach(() => vi.restoreAllMocks());

function Harness({ onClose }: { onClose: () => void }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setIsOpen(true)}>
        Enquire
      </button>
      <Modal
        isOpen={isOpen}
        title="Enquiry"
        onClose={() => {
          onClose();
          setIsOpen(false);
        }}
      >
        <dialog open aria-label="Sign in">
          <input aria-label="Phone" />
        </dialog>
      </Modal>
    </>
  );
}

async function openModal(onClose = vi.fn()) {
  const user = userEvent.setup();
  render(<Harness onClose={onClose} />);
  const opener = screen.getByRole('button', { name: 'Enquire' });
  await user.click(opener);
  return { user, opener, onClose, modal: screen.getByRole('dialog', { name: 'Enquiry' }) };
}

describe('the shared pop-up window', () => {
  test('is a native modal dialog, so the browser moves and holds the focus', async () => {
    const showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal');
    const { modal } = await openModal();
    expect(modal.tagName).toBe('DIALOG');
    expect(showModal).toHaveBeenCalled();
    expect(showModal.mock.contexts).toContain(modal);
  });

  test('gives the focus back to the control that opened it', async () => {
    const { user, opener } = await openModal();
    const close = screen.getByRole('button', { name: 'Close dialog' });
    await user.click(close);
    expect(screen.queryByRole('dialog', { name: 'Enquiry' })).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  test('closes on a click on the dimmed page, not on one inside the card', async () => {
    const { user, modal, onClose } = await openModal();
    await user.click(screen.getByRole('heading', { name: 'Enquiry' }));
    expect(onClose).not.toHaveBeenCalled();
    await user.click(modal);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('closes on Escape, which a dialog receives as `cancel`', async () => {
    const { modal, onClose } = await openModal();
    fireEvent(modal, new Event('cancel', { cancelable: true }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('stays open when Escape belongs to a dialog on top of it', async () => {
    const { onClose } = await openModal();
    const top = screen.getByRole('dialog', { name: 'Sign in' });
    fireEvent.keyDown(screen.getByLabelText('Phone'), { key: 'Escape' });
    fireEvent(top, new Event('cancel', { bubbles: false, cancelable: true }));
    fireEvent(top, new Event('close'));
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('a dropped connection that reaches the error page', () => {
  test.each([
    ["Safari's 'Load failed'", 'Load failed'],
    ['apiFetch giving up', SLOW_MESSAGE],
  ])('reads %s as a connection problem, not a crash', async (_name, message) => {
    const report = vi.spyOn(reportError, 'reportClientError').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const router = createMemoryRouter([
      {
        path: '/',
        loader: () => {
          throw new TypeError(message);
        },
        element: null,
        errorElement: <RouteErrorBoundary />,
        hydrateFallbackElement: <p>Loading</p>,
      },
    ]);
    render(<RouterProvider router={router} />);
    expect(await screen.findByText('We cannot reach our servers')).toBeInTheDocument();
    expect(report).not.toHaveBeenCalled();
  });
});

describe.each([
  ['AppShell', AppShell],
  ['PropertyLayout', PropertyLayout],
])('a page change inside %s', (_name, Layout) => {
  function renderLayout() {
    const loader = vi.fn(() => new Promise<null>(() => undefined));
    const router = createMemoryRouter([
      {
        element: <Layout />,
        children: [
          {
            path: '/',
            element: (
              <>
                <Link to="/slow">Open the home</Link>
                <a href="#details">Jump to details</a>
                <dialog open aria-label="Sign in">
                  <Link to="/slow">Read the terms</Link>
                </dialog>
              </>
            ),
          },
          { path: '/slow', loader, element: <p>Arrived</p> },
        ],
      },
    ]);
    render(<RouterProvider router={router} />);
    return { router, loader };
  }
  const goOffline = () => vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);
  const OFFLINE = 'You seem to be offline. Check your connection and try again.';

  test('shows that work is going on, once the wait is long enough to notice', async () => {
    renderLayout();
    // A screen reader announces text put into a region it already has, not a region that arrives filled.
    const regions = [...document.querySelectorAll('[aria-live="polite"]')];
    fireEvent.click(screen.getByRole('link', { name: 'Open the home' }));
    expect(screen.queryByText('Loading page…')).not.toBeInTheDocument();
    const status = await screen.findByText('Loading page…');
    expect(regions).toContain(status);
  });

  test('offline, a link keeps the visitor on the page and says why', async () => {
    const { router, loader } = renderLayout();
    goOffline();
    fireEvent.click(screen.getByRole('link', { name: 'Open the home' }));
    expect(screen.getByText(OFFLINE)).toHaveAttribute('role', 'alert');
    expect(loader).not.toHaveBeenCalled();
    expect(router.state.location.pathname).toBe('/');

    act(() => void window.dispatchEvent(new Event('online')));
    await waitFor(() => expect(screen.queryByText(OFFLINE)).not.toBeInTheDocument());
  });

  test('offline, a link in an open dialog is answered inside the dialog', () => {
    renderLayout();
    goOffline();
    const dialog = screen.getByRole('dialog', { name: 'Sign in' }) as HTMLDialogElement;
    fireEvent.click(screen.getByRole('link', { name: 'Read the terms' }));
    // Outside a modal dialog the page is covered and inert.
    expect(dialog).toContainElement(screen.getByText(OFFLINE));

    // A menu that closes on the tap leaves the answer on the page.
    act(() => dialog.close());
    expect(dialog).not.toContainElement(screen.getByText(OFFLINE));
    act(() => void window.dispatchEvent(new Event('online')));
    expect(screen.queryByText(OFFLINE)).not.toBeInTheDocument();
  });

  test('an offline message already gone does not come back when the dialog closes', () => {
    renderLayout();
    goOffline();
    const dialog = screen.getByRole('dialog', { name: 'Sign in' }) as HTMLDialogElement;
    fireEvent.click(screen.getByRole('link', { name: 'Read the terms' }));
    act(() => void window.dispatchEvent(new Event('online')));
    act(() => dialog.close());
    expect(screen.queryByText(OFFLINE)).not.toBeInTheDocument();
  });

  test('offline, a jump within the page is left alone', () => {
    renderLayout();
    goOffline();
    expect(fireEvent.click(screen.getByRole('link', { name: 'Jump to details' }))).toBe(true);
    expect(screen.queryByText(OFFLINE)).not.toBeInTheDocument();
  });
});
