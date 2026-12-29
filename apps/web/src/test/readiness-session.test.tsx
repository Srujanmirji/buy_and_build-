import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, Route, RouterProvider, createMemoryRouter, createRoutesFromElements } from 'react-router';
import App from '../root';
import { RequireAuth } from '../app/guards/RequireAuth';
import { AgentOnboardingPage } from '../features/agent/routes/AgentOnboardingPage';
import { AgentWorkspaceGuard } from '../features/agent/components/layout/AgentWorkspaceGuard';
import * as agentApi from '../features/agent/agent.api';
import { EditPropertyPage } from '../features/properties/routes/EditPropertyPage';
import * as listingsApi from '../shared/api/listings.api';
import { problemFrom } from '../shared/api/problem';
import { clearSession } from '../shared/stores/session.store';
import { signInAsBuyer } from './sessionTestUtils';

/** A form that is open when the server refuses the session keeps what was typed. */
beforeEach(() => {
  localStorage.clear();
  clearSession();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** The server ends the session, and any call, here a background read, is refused. */
async function refuseSession() {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 401 })));
  await act(async () => {
    await problemFrom(
      new Response(JSON.stringify({ type: 'about:blank', title: 'Unauthorized', status: 401, code: 'SESSION_INVALID' }), {
        status: 401,
      }),
      'Could not load.',
    );
    // The session check this starts is not awaited: let it end in here, where React expects updates.
    await new Promise((resolve) => setTimeout(resolve));
  });
  await screen.findByRole('button', { name: 'Sign in' });
}

const signInAgain = (id?: string) => act(() => void signInAsBuyer(id ? { id } : {}));

function renderUnderRoot(path: string, element: React.ReactNode, url = path) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 200 })));
  // The site's own kind of router: the form's question before leaving needs it.
  const routes = createRoutesFromElements(
    <Route element={<App />}>
      <Route path={path} element={element} />
      <Route path="/other" element={<RequireAuth>Other private page</RequireAuth>} />
      <Route path="/auth" element={<p>Sign-in page</p>} />
      <Route path="/agent/login" element={<p>Agent sign-in page</p>} />
    </Route>,
  );
  return render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: [url] })} />);
}

const guardedForm = (
  <RequireAuth>
    <input aria-label="Note" />
    <Link to="/other">Other page</Link>
  </RequireAuth>
);

describe('a signed-in-only form when the session is refused', () => {
  async function typeThenRefuse() {
    const user = userEvent.setup();
    signInAsBuyer();
    renderUnderRoot('/form', guardedForm);
    await user.type(screen.getByLabelText('Note'), 'two loads of sand');
    await refuseSession();
    return user;
  }

  test('stays open, asks for sign-in over it, and keeps the text once signed in', async () => {
    await typeThenRefuse();
    expect(screen.getByRole('dialog', { name: 'Sign in again to carry on' })).toHaveAttribute('open');
    expect(screen.getByLabelText('Note')).toHaveValue('two loads of sand');

    signInAgain();

    expect(screen.getByLabelText('Note')).toHaveValue('two loads of sand');
    expect(screen.queryByRole('button', { name: 'Sign in' })).not.toBeInTheDocument();
  });

  test('closing the dialog keeps the form, with a way to open it again', async () => {
    const user = await typeThenRefuse();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'Sign in again to carry on' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Note')).toHaveValue('two loads of sand');

    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByRole('dialog', { name: 'Sign in again to carry on' })).toHaveAttribute('open');
  });

  test('a page where nothing was typed goes to sign-in, as before', async () => {
    signInAsBuyer();
    renderUnderRoot('/form', guardedForm);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 401 })));
    await act(async () => void window.dispatchEvent(new Event('online')));

    expect(await screen.findByText('Sign-in page')).toBeInTheDocument();
  });

  test('another account gets an empty form', async () => {
    await typeThenRefuse();
    signInAgain('user-other');
    expect(screen.getByLabelText('Note')).toHaveValue('');
  });

  test('a sign-out still closes it', async () => {
    await typeThenRefuse();
    act(() => clearSession());
    expect(screen.getByText('Sign-in page')).toBeInTheDocument();
  });

  test('another signed-in-only page is not opened', async () => {
    const user = await typeThenRefuse();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await user.click(screen.getByRole('link', { name: 'Other page' }));
    expect(screen.getByText('Sign-in page')).toBeInTheDocument();
  });
});

test('an agent form stays open too', async () => {
  const user = userEvent.setup();
  signInAsBuyer();
  const standing = vi
    .spyOn(agentApi, 'fetchAgentStanding')
    .mockResolvedValue({ isAgent: true, isApproved: true, isRemoved: false } as never);
  renderUnderRoot(
    '/agent/projects/new',
    <AgentWorkspaceGuard>
      <input aria-label="Project name" />
    </AgentWorkspaceGuard>,
  );
  await user.type(await screen.findByLabelText('Project name'), 'Green Acres');

  await refuseSession();
  signInAgain();

  expect(screen.getByLabelText('Project name')).toHaveValue('Green Acres');
  await waitFor(() => expect(standing).toHaveBeenCalledTimes(1));
});

test('the edit form keeps unsaved answers, and does not read the listing over them', async () => {
  const user = userEvent.setup();
  signInAsBuyer();
  const read = vi.spyOn(listingsApi, 'fetchOwnListing').mockResolvedValue({
    listing: {
      id: 'l-1',
      listingCode: 'PROP-2026-000010',
      title: '2 BHK flat for rent',
      description: '',
      purpose: 'rent',
      propertyType: 'apartment',
      localityPublic: 'Vidyanagar',
      city: 'Dharwad',
      state: 'Karnataka',
      pincode: '580029',
      monthlyRentPaise: 15_000_00,
      bedrooms: 2,
      builtUpAreaSqft: 1050,
      isVerified: false,
      isAvailable: true,
      publishedAt: null,
    },
    status: 'live',
    relationship: 'owner',
  } as never);
  vi.spyOn(listingsApi, 'fetchListingPhotos').mockResolvedValue([]);
  renderUnderRoot('/properties/edit/l-1', <EditPropertyPage />);
  await user.click(await screen.findByRole('button', { name: 'Go to Price and terms' }));
  const price = await screen.findByLabelText(/Monthly rent/);
  await user.clear(price);
  await user.type(price, '17500');
  const typed = (price as HTMLInputElement).value;

  await refuseSession();
  // The form has a sign-in dialog of its own, closed: the ids must find the open one first.
  expect(screen.getByRole('dialog', { name: 'Sign in again to carry on' })).toContainElement(
    document.getElementById('sign-in-dialog-phone'),
  );
  signInAgain();

  expect(screen.getByLabelText(/Monthly rent/)).toHaveValue(typed);
  expect(read).toHaveBeenCalledTimes(1);
});

test('the agent application keeps its answers, from one step to the next too', async () => {
  const user = userEvent.setup();
  signInAsBuyer();
  vi.spyOn(agentApi, 'fetchMyAgentApplication').mockResolvedValue(null);
  vi.spyOn(agentApi, 'startAgentApplication').mockResolvedValue({ agentType: 'company' } as never);
  renderUnderRoot('/agent/onboarding/:stepId?', <AgentOnboardingPage />, '/agent/onboarding');
  const radios = await screen.findAllByRole('radio');
  await user.click(radios[1]!);
  await user.click(screen.getByRole('button', { name: /Continue/ }));
  await screen.findByRole('button', { name: /Back/ });

  await refuseSession();
  // The steps have addresses of their own: going back while signed out must not drop the answers.
  await user.click(screen.getByRole('button', { name: 'Close' }));
  await user.click(screen.getByRole('button', { name: /Back/ }));
  expect(screen.queryByText('Agent sign-in page')).not.toBeInTheDocument();
  signInAgain();

  expect(screen.getAllByRole('radio')[1]).toBeChecked();
});
