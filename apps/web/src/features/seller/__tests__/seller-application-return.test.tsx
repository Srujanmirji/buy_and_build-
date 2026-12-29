import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { clearSession, setSession } from '../../../shared/stores/session.store';
import { APPLICATION_DRAFT_KEY } from '../application-draft';
import { SellerPage } from '../routes/SellerPage';

/**
 * An applicant's way back: adding documents before and after sending, and
 * answering a reviewer who asked for more, in a new visit.
 */
const APPLICATION = {
  referenceNumber: 'BNB-SELLER-2026-100001',
  status: 'submitted',
  sellerTypes: ['materials'],
  businessName: 'Dharwad Traders',
  submittedAt: '2026-12-20T10:00:00.000Z',
  reviewerFeedback: null as string | null,
};
const DRAFT = {
  userId: 'u1',
  selling: { selectedTypes: ['materials'], materialSubRole: 'Retailer' },
  business: {
    businessName: 'Dharwad Traders',
    businessType: 'Partnership Firm',
    businessEmail: '',
    businessMobile: '',
    registeredAddress: '12 Station Road, Dharwad',
    warehouseAddress: '',
    gstStatus: 'unregistered',
    documents: {},
  },
  listing: {
    pincodes: ['580020'],
    products: [
      { skuId: '11111111-1111-4111-8111-111111111111', name: 'Cement', brand: 'UltraTech', unit: 'bag', priceText: '365' },
    ],
  },
};
const ASKED = { ...APPLICATION, status: 'more_info_required', reviewerFeedback: 'The PAN card is blurry.' };

/** The API, as far as this page asks it. */
function serve(application: typeof APPLICATION | null) {
  const sent: { path: string; body: unknown }[] = [];
  let current = application;
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const path = String(input);
    if (path.endsWith('/applications/mine')) return Response.json(current);
    if (path.endsWith('/applications') && init?.method === 'POST') {
      sent.push({ path, body: JSON.parse(String(init.body)) });
      current = { ...APPLICATION, submittedAt: '2026-12-23T10:00:00.000Z' };
      return Response.json(current, { status: 201 });
    }
    if (init?.method === 'PUT') {
      sent.push({ path, body: init.body });
      return Response.json({
        id: '22222222-2222-4222-8222-222222222222',
        kind: 'pan',
        contentType: 'image/jpeg',
        sizeBytes: 2048,
        originalName: 'pan.jpg',
        uploadedAt: '2026-12-23T10:00:00.000Z',
      });
    }
    return Response.json([]);
  });
  return sent;
}

const visit = (query: string) =>
  render(
    <MemoryRouter initialEntries={[`/seller?view=wizard&step=${query}`]}>
      <SellerPage />
    </MemoryRouter>,
  );
const choosePan = async () =>
  fireEvent.change(await screen.findByLabelText('PAN card copy'), {
    target: { files: [new File(['x'], 'pan.jpg', { type: 'image/jpeg' })] },
  });
const storedDraft = () => JSON.parse(localStorage.getItem(APPLICATION_DRAFT_KEY) ?? 'null');

beforeEach(() => {
  localStorage.clear();
  setSession({ id: 'u1', name: 'Ravi', phone: '+919845012345', isOnboarded: true }, 'buyer');
});
afterEach(() => {
  vi.restoreAllMocks();
  clearSession();
});

describe('documents', () => {
  test('an applicant who has sent the form can still add them on the status page', async () => {
    const sent = serve(APPLICATION);
    visit('status');

    await choosePan();

    expect(await screen.findByText(/pan\.jpg/)).toBeInTheDocument();
    expect(sent[0]?.path).toContain('/v1/seller/applications/documents/pan');
    for (const label of ['Address proof', 'GST registration certificate', 'Business registration proof']) {
      expect(screen.getByLabelText(label)).toHaveAttribute('type', 'file');
    }
    // No payouts at launch, so no bank papers; and never an Aadhaar card.
    expect(screen.queryByLabelText(/cheque|Aadhaar/i)).toBeNull();
  });

  test('a decided application offers no uploads', async () => {
    serve({ ...APPLICATION, status: 'approved' });
    visit('status');

    expect(await screen.findByText('You are approved to sell')).toBeInTheDocument();
    expect(screen.queryByLabelText('PAN card copy')).toBeNull();
  });

  test('an application only begun is not called under review', async () => {
    serve({ ...APPLICATION, status: 'draft', submittedAt: null as never, sellerTypes: [] });
    visit('status');

    expect(await screen.findByText('Application not sent yet')).toBeInTheDocument();
    expect(screen.queryByText(/under review/i)).toBeNull();
  });
});

describe('before the server has answered', () => {
  test('a pending check is not "not sent yet"', async () => {
    vi.spyOn(globalThis, 'fetch').mockReturnValue(new Promise(() => {}));
    visit('status');

    expect(await screen.findByText('Checking your application…')).toBeInTheDocument();
    expect(screen.queryByText('Application not sent yet')).toBeNull();
  });

  test.each([500, 503, 401])('a %i says it could not check, and Try again shows the application', async (status) => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({}, { status }));
    visit('status');

    expect(await screen.findByText(/could not check whether you have already applied/i)).toBeInTheDocument();
    expect(screen.queryByTestId('step-status')).toBeNull();
    expect(screen.queryByText('Application not sent yet')).toBeNull();

    vi.restoreAllMocks();
    serve(APPLICATION);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Application under review')).toBeInTheDocument();
    expect(screen.queryByText(/could not check/i)).toBeNull();
  });

  test('an account that never applied is told nothing has been sent', async () => {
    serve(null);
    visit('status');

    expect(await screen.findByText('Application not sent yet')).toBeInTheDocument();
  });
});

describe('asked for more information', () => {
  test('the applicant finds every answer in a new visit, and can send it again', async () => {
    localStorage.setItem(APPLICATION_DRAFT_KEY, JSON.stringify(DRAFT));
    const sent = serve(ASKED);
    visit('status');

    expect(await screen.findByText('The PAN card is blurry.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Update my application' }));

    // ID numbers are never kept on the device, so those are typed again.
    expect(screen.getByTestId('step-identity')).toBeInTheDocument();
    expect(screen.getByText('Step 3 of 8')).toBeInTheDocument();
    await choosePan();
    expect(await screen.findByText(/pan\.jpg/)).toBeInTheDocument();
    for (const [label, value] of [
      [/Full Name/, 'Ravi Kumar'],
      [/Date of Birth/, '1990-01-01'],
      [/Aadhaar Number/, '234567890123'],
      [/PAN Number/, 'ABCDE1234F'],
      [/Residential Address/, '12 Station Road'],
    ] as const) {
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    }
    fireEvent.click(screen.getByRole('button', { name: /^Continue/ }));

    expect(screen.getByLabelText(/Business Name/)).toHaveValue('Dharwad Traders');
    fireEvent.change(screen.getByLabelText(/Business Name/), { target: { value: 'Dharwad Traders and Sons' } });
    fireEvent.click(screen.getByRole('button', { name: /Save & Continue →/ }));
    // A reload now would keep what was changed.
    await waitFor(() => expect(storedDraft().business.businessName).toBe('Dharwad Traders and Sons'));

    fireEvent.click(screen.getByRole('button', { name: /Save & Continue →/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Save & Continue →/ }));
    for (const box of within(await screen.findByTestId('step-review')).getAllByRole('checkbox')) fireEvent.click(box);
    fireEvent.click(screen.getByRole('button', { name: /Submit for Review/ }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /Submit|Confirm/ }));

    expect(await screen.findByText('Application under review')).toBeInTheDocument();
    expect(screen.queryByText('The PAN card is blurry.')).toBeNull();
    const body = sent.find(({ path }) => path.endsWith('/applications'))?.body;
    expect(body).toMatchObject({
      selling: { selectedTypes: ['materials'] },
      business: { businessName: 'Dharwad Traders and Sons' },
      listing: { pincodes: ['580020'], offers: [{ pricePaise: 36500 }] },
    });
    // Kept in case the reviewer asks again, without the ID numbers.
    expect(storedDraft().business.businessName).toBe('Dharwad Traders and Sons');
    expect(localStorage.getItem(APPLICATION_DRAFT_KEY)).not.toMatch(/234567890123|ABCDE1234F/);
  });

  test('jumping past Identity to Review sends nothing: the ID numbers would be lost', async () => {
    localStorage.setItem(APPLICATION_DRAFT_KEY, JSON.stringify(DRAFT));
    const sent = serve(ASKED);
    visit('status');
    await screen.findByText('The PAN card is blurry.');

    fireEvent.click(screen.getByRole('button', { name: /^Review/ }));
    for (const box of within(screen.getByTestId('step-review')).getAllByRole('checkbox')) fireEvent.click(box);
    fireEvent.click(screen.getByRole('button', { name: /Submit for Review/ }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /Submit|Confirm/ }));

    expect(await screen.findByTestId('step-identity')).toBeInTheDocument();
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Type your Aadhaar and PAN numbers again');
    // Above the form and in view, or a phone shows only a blank form.
    expect(alert.compareDocumentPosition(screen.getByTestId('step-identity'))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    await waitFor(() => expect(alert).toHaveFocus());
    expect(sent).toEqual([]);
  });

  test('on another device what they sell is known, so the materials steps are there', async () => {
    serve(ASKED);
    visit('status');

    fireEvent.click(await screen.findByRole('button', { name: 'Update my application' }));

    expect(screen.getByText('Step 3 of 8')).toBeInTheDocument();
    await waitFor(() => expect(storedDraft().selling.selectedTypes).toEqual(['materials']));
    // The form is blank here, so it says why and where the answers are.
    expect(screen.getByTestId('blank-form-notice')).toHaveTextContent(/only on the phone or computer you applied from/);
  });

  test('on the same device only the ID details are said to be missing', async () => {
    localStorage.setItem(APPLICATION_DRAFT_KEY, JSON.stringify(DRAFT));
    serve(ASKED);
    visit('status');
    await screen.findByText('The PAN card is blurry.');
    expect(screen.queryByTestId('blank-form-notice')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Update my application' }));

    expect(screen.getByTestId('blank-form-notice')).toHaveTextContent(/^Type your name, .* again/);
  });

  test('the copy on this device goes once the application is approved', async () => {
    localStorage.setItem(APPLICATION_DRAFT_KEY, JSON.stringify(DRAFT));
    serve({ ...APPLICATION, status: 'approved' });
    visit('status');

    expect(await screen.findByText('You are approved to sell')).toBeInTheDocument();
    expect(localStorage.getItem(APPLICATION_DRAFT_KEY)).toBeNull();
  });
});

describe('the Business step', () => {
  const open = async () => {
    localStorage.setItem(
      APPLICATION_DRAFT_KEY,
      JSON.stringify({ ...DRAFT, business: { ...DRAFT.business, businessType: '' } }),
    );
    serve(null);
    visit('business');
    await waitFor(() => expect(screen.getByLabelText(/Business Name/)).toHaveValue('Dharwad Traders'));
  };
  const goOn = () => fireEvent.click(screen.getByRole('button', { name: /Save & Continue →/ }));

  test('asks for the business type instead of showing one nobody chose', async () => {
    await open();
    expect(screen.getByLabelText(/Business Type/)).toHaveDisplayValue('Choose one');

    goOn();
    expect(screen.getByText('Choose your business type')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Business Type/), { target: { value: 'Sole Proprietorship' } });
    goOn();
    expect(screen.queryByTestId('step-business')).toBeNull();
    await waitFor(() => expect(storedDraft().business.businessType).toBe('Sole Proprietorship'));
  });

  test('refuses a short GSTIN here, not at the end; blank is fine', async () => {
    await open();
    fireEvent.change(screen.getByLabelText(/Business Type/), { target: { value: 'Partnership Firm' } });
    fireEvent.change(screen.getByLabelText(/GSTIN/), { target: { value: '29AAAAA0000A1Z' } });
    goOn();
    expect(screen.getByText(/A GSTIN is 15 characters/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/GSTIN/), { target: { value: ' ' } });
    goOn();
    expect(screen.queryByTestId('step-business')).toBeNull();
  });

  test('Save Draft keeps what is typed, as it says', async () => {
    await open();
    fireEvent.change(screen.getByLabelText(/Business Name/), { target: { value: 'New Name' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Draft' }));

    await waitFor(() => expect(storedDraft().business.businessName).toBe('New Name'));
  });
});

test('the saved notice is announced and stays until it is dismissed', async () => {
  serve(null);
  visit('business');
  const save = await screen.findByRole('button', { name: 'Save & Continue Later' });

  // Faked before the click, so a timer the click starts is one the test can run.
  vi.useFakeTimers();
  try {
    fireEvent.click(save);
    act(() => vi.advanceTimersByTime(60_000));
    const notice = screen.getByText(/Saved on this device/).closest('[role="status"]');
    fireEvent.click(within(notice as HTMLElement).getByRole('button', { name: 'Dismiss notice' }));
    expect(screen.queryByText(/Saved on this device/)).not.toBeInTheDocument();
  } finally {
    vi.useRealTimers();
  }
});
