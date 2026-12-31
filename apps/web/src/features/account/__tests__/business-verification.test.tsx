import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('../../../shared/api/businesses.api');
vi.mock('../../../shared/api/interests.api', async (original) => ({
  ...(await original<typeof import('../../../shared/api/interests.api')>()),
  interestSummary: vi.fn().mockResolvedValue({
    thisMonth: 0,
    lastMonth: 0,
    thisWeek: 0,
    today: 0,
    topService: null,
    topArea: null,
    areas: [],
    recent: [],
  }),
}));
vi.mock('../../../shared/api/provider-checks.api', async (original) => ({
  ...(await original<typeof import('../../../shared/api/provider-checks.api')>()),
  myChecks: vi.fn(),
  sendCheck: vi.fn(),
}));

import type {
  OwnProvider,
  ProviderVerificationCheck,
  ProviderVerificationChecks,
} from '@buybuild/contracts/types';
import { myBusinesses } from '../../../shared/api/businesses.api';
import { ApiError } from '../../../shared/api/problem';
import { myChecks, sendCheck } from '../../../shared/api/provider-checks.api';
import { AccountBusinessPage } from '../routes/AccountBusinessPage';

const BUSINESS: OwnProvider = {
  id: '9b2f1c4e-0000-4000-8000-0000000000e1',
  listingCode: 'SRV-2026-000001',
  businessName: 'Hubli Plumbing Works',
  category: 'plumbers',
  about: 'Leak repairs and new fittings',
  locality: 'Deshpande Nagar',
  city: 'Dharwad',
  experienceYears: 4,
  projectsCompleted: 12,
  ratingCount: 0,
  averageRating: null,
  isVerified: false,
  publishedAt: '2026-11-01T10:00:00.000Z',
  status: 'published',
  reviewerFeedback: null,
};

const check = (
  kind: ProviderVerificationCheck['kind'],
  status: ProviderVerificationCheck['status'],
  extra: Partial<ProviderVerificationCheck> = {},
): ProviderVerificationCheck => ({
  kind,
  // The server sends a PAN masked.
  reference: kind === 'identity' ? '••••••234F' : '29ABCDE1234F1Z5',
  fileName: `${kind}.pdf`,
  status,
  reviewerNote: null,
  uploadedAt: '2026-12-10T10:00:00.000Z',
  reviewedAt: status === 'pending' ? null : '2026-12-11T10:00:00.000Z',
  ...extra,
});
const PLUMBER_KINDS: ProviderVerificationChecks['kinds'] = ['identity', 'gstin', 'trade_licence'];
const summary = (
  checks: ProviderVerificationCheck[],
  isVerified = false,
  kinds = PLUMBER_KINDS,
): ProviderVerificationChecks => ({ kinds, checks, isVerified });

const renderPage = async (business: OwnProvider = BUSINESS) => {
  vi.mocked(myBusinesses).mockResolvedValue([business]);
  const view = render(
    <MemoryRouter>
      <AccountBusinessPage />
    </MemoryRouter>,
  );
  await screen.findByRole('heading', { name: business.businessName });
  return view;
};
const section = async () =>
  (await screen.findByRole('heading', { name: 'Get verified' })).closest('section') as HTMLElement;
const row = async (name: string) => within(await section()).findByRole('listitem', { name });
const pdf = (name = 'pan.pdf') => new File(['%PDF-1.4'], name, { type: 'application/pdf' });

describe('getting a business verified', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(cleanup);

  test('asks for a PAN card, and a GSTIN or a trade licence, and says where each stands', async () => {
    vi.mocked(myChecks).mockResolvedValue(
      summary([
        check('identity', 'approved'),
        check('gstin', 'rejected', { reviewerNote: 'The GSTIN on the file does not match.' }),
      ]),
    );
    await renderPage();

    expect(await row('PAN card')).toHaveTextContent('Approved');
    const gstin = await row('GSTIN');
    expect(gstin).toHaveTextContent('Needs a new file');
    expect(gstin).toHaveTextContent('The GSTIN on the file does not match.');
    // Sent back: the form is open, so fixing it is one step.
    expect(within(gstin).getByLabelText('GSTIN file')).toBeInTheDocument();
    expect(await row('Trade licence')).toHaveTextContent('Not sent');
    expect(within(await section()).queryByRole('listitem', { name: /Architecture/ })).toBeNull();
    expect((await section()).textContent).not.toMatch(/aadhaar/i);
    expect(myChecks).toHaveBeenCalledWith(BUSINESS.id);
  });

  test('an architect is also asked for their Council of Architecture registration', async () => {
    vi.mocked(myChecks).mockResolvedValue(
      summary([], false, ['identity', 'gstin', 'trade_licence', 'coa']),
    );
    await renderPage({ ...BUSINESS, category: 'architects' });
    expect(await row('Council of Architecture registration')).toHaveTextContent('Not sent');
  });

  test('sending a PAN card puts it with our team', async () => {
    const user = userEvent.setup();
    vi.mocked(myChecks)
      .mockResolvedValueOnce(summary([]))
      .mockResolvedValue(summary([check('identity', 'pending')]));
    vi.mocked(sendCheck).mockResolvedValue(check('identity', 'pending'));
    await renderPage();

    const pan = await row('PAN card');
    const file = pdf();
    await user.type(within(pan).getByLabelText('PAN number'), ' abcde1234f ');
    await user.upload(within(pan).getByLabelText('PAN card file'), file);
    await user.click(within(pan).getByRole('button', { name: 'Send' }));

    expect(sendCheck).toHaveBeenCalledWith(BUSINESS.id, 'identity', file, 'abcde1234f');
    expect(await within(pan).findByRole('status')).toHaveTextContent(
      'Sent. Our team will check it.',
    );
    expect(pan).toHaveTextContent('With our team');
  });

  test('a file over 8MB is refused before it is sent', async () => {
    const user = userEvent.setup();
    vi.mocked(myChecks).mockResolvedValue(summary([]));
    await renderPage();

    const pan = await row('PAN card');
    const big = pdf('big.pdf');
    Object.defineProperty(big, 'size', { value: 9 * 1024 * 1024 });
    await user.type(within(pan).getByLabelText('PAN number'), 'ABCDE1234F');
    await user.upload(within(pan).getByLabelText('PAN card file'), big);
    await user.click(within(pan).getByRole('button', { name: 'Send' }));

    expect(within(pan).getByRole('alert')).toHaveTextContent('That file is 9MB. The limit is 8MB.');
    expect(sendCheck).not.toHaveBeenCalled();
  });

  test('sending with no file chosen says so, and sends nothing', async () => {
    const user = userEvent.setup();
    vi.mocked(myChecks).mockResolvedValue(summary([]));
    await renderPage();

    const pan = await row('PAN card');
    await user.type(within(pan).getByLabelText('PAN number'), 'ABCDE1234F');
    await user.click(within(pan).getByRole('button', { name: 'Send' }));

    expect(within(pan).getByRole('alert')).toHaveTextContent('Choose a file to send.');
    expect(sendCheck).not.toHaveBeenCalled();
  });

  test('a PAN is typed in full: a short or masked one is caught before sending', async () => {
    const user = userEvent.setup();
    vi.mocked(myChecks).mockResolvedValue(
      summary([check('identity', 'rejected', { reviewerNote: 'Card is blurred, send again.' })]),
    );
    await renderPage();

    const pan = await row('PAN card');
    // A rejected check opens with its form showing.
    const input = within(pan).getByLabelText('PAN number');
    expect(input).toHaveValue('');
    expect(input).toHaveAccessibleDescription(
      'We don’t show your PAN again once it is sent, so type it in full.',
    );

    await user.type(input, '••••••234F');
    await user.upload(within(pan).getByLabelText('PAN card file'), pdf());
    await user.click(within(pan).getByRole('button', { name: 'Send' }));
    expect(within(pan).getByRole('alert')).toHaveTextContent(
      'Type your 10-character PAN in full, like ABCDE1234F.',
    );
    expect(sendCheck).not.toHaveBeenCalled();
  });

  test('a number the server refuses says why, and the check stays as it was', async () => {
    const user = userEvent.setup();
    vi.mocked(myChecks).mockResolvedValue(summary([]));
    vi.mocked(sendCheck).mockRejectedValue(
      new ApiError(400, 'That number doesn’t look right. Check it and send it again.'),
    );
    await renderPage();

    const gstin = await row('GSTIN');
    await user.type(within(gstin).getByLabelText('GSTIN'), '29ABCDE');
    await user.upload(within(gstin).getByLabelText('GSTIN file'), pdf());
    await user.click(within(gstin).getByRole('button', { name: 'Send' }));

    expect(await within(gstin).findByRole('alert')).toHaveTextContent(
      'That number doesn’t look right. Check it and send it again.',
    );
    expect(gstin).toHaveTextContent('Not sent');
  });

  test('replacing an approved file warns first, and the badge follows the checks', async () => {
    const user = userEvent.setup();
    const verified = summary([check('identity', 'approved'), check('gstin', 'approved')], true);
    vi.mocked(myChecks)
      .mockResolvedValueOnce(verified)
      .mockResolvedValue(summary([check('identity', 'pending'), check('gstin', 'approved')]));
    vi.mocked(sendCheck).mockResolvedValue(check('identity', 'pending'));
    const { container } = await renderPage({ ...BUSINESS, isVerified: true });
    expect(container.querySelector('.svc-badge-verified')).not.toBeNull();

    const pan = await row('PAN card');
    expect(within(pan).queryByLabelText('PAN card file')).toBeNull();
    await user.click(within(pan).getByRole('button', { name: 'Send a new file' }));
    expect(pan).toHaveTextContent('Sending a new file puts this check back with our team.');
    // A PAN comes back masked, so it is typed again rather than resent masked.
    expect(within(pan).getByLabelText('PAN number')).toHaveValue('');
    await user.type(within(pan).getByLabelText('PAN number'), 'ABCDE1234F');
    await user.upload(within(pan).getByLabelText('PAN card file'), pdf());
    await user.click(within(pan).getByRole('button', { name: 'Send' }));

    expect(await within(pan).findByRole('status')).toHaveTextContent('Sent.');
    expect(container.querySelector('.svc-badge-verified')).toBeNull();
  });

  test('the owner can open the file they sent', async () => {
    vi.mocked(myChecks).mockResolvedValue(summary([check('identity', 'pending')]));
    await renderPage();
    expect(
      within(await row('PAN card')).getByRole('link', { name: /identity\.pdf/ }),
    ).toHaveAttribute('href', `/v1/services/providers/${BUSINESS.id}/checks/identity/file`);
  });

  test('a failed load says so and can be tried again', async () => {
    const user = userEvent.setup();
    vi.mocked(myChecks)
      .mockRejectedValueOnce(new Error('Could not load your checks.'))
      .mockResolvedValue(summary([]));
    await renderPage();

    const box = await section();
    expect(await within(box).findByRole('alert')).toHaveTextContent('Could not load your checks.');
    await user.click(within(box).getByRole('button', { name: 'Try again' }));
    expect(await row('PAN card')).toHaveTextContent('Not sent');
  });

  test('an unlisted business is not asked for evidence', async () => {
    vi.mocked(myChecks).mockResolvedValue(summary([]));
    await renderPage({ ...BUSINESS, status: 'archived' });
    expect(screen.queryByRole('heading', { name: 'Get verified' })).toBeNull();
    expect(myChecks).not.toHaveBeenCalled();
  });

  test('focus follows the form: to the number, back to the button, then to what happened', async () => {
    const user = userEvent.setup();
    vi.mocked(myChecks).mockResolvedValue(summary([check('identity', 'approved')]));
    vi.mocked(sendCheck).mockResolvedValue(check('identity', 'pending'));
    await renderPage();
    const pan = await row('PAN card');

    await user.click(within(pan).getByRole('button', { name: 'Send a new file' }));
    expect(within(pan).getByLabelText('PAN number')).toHaveFocus();
    await user.click(within(pan).getByRole('button', { name: 'Cancel' }));
    expect(within(pan).getByRole('button', { name: 'Send a new file' })).toHaveFocus();

    await user.click(within(pan).getByRole('button', { name: 'Send a new file' }));
    await user.type(within(pan).getByLabelText('PAN number'), 'ABCDE1234F');
    await user.upload(within(pan).getByLabelText('PAN card file'), pdf());
    await user.click(within(pan).getByRole('button', { name: 'Send' }));
    const said = await within(pan).findByRole('status');
    await waitFor(() => expect(said).toHaveFocus());
  });

  test('a file just over the limit says by how much', async () => {
    const user = userEvent.setup();
    vi.mocked(myChecks).mockResolvedValue(summary([]));
    await renderPage();
    const pan = await row('PAN card');
    const big = pdf('photo.pdf');
    Object.defineProperty(big, 'size', { value: 8.4 * 1024 * 1024 });
    await user.type(within(pan).getByLabelText('PAN number'), 'ABCDE1234F');
    await user.upload(within(pan).getByLabelText('PAN card file'), big);
    await user.click(within(pan).getByRole('button', { name: 'Send' }));
    expect(within(pan).getByRole('alert')).toHaveTextContent(
      'That file is 8.4MB. The limit is 8MB.',
    );
  });

  test('a pasted dash is made plain, and other scripts are refused before sending', async () => {
    const user = userEvent.setup();
    vi.mocked(myChecks).mockResolvedValue(summary([]));
    vi.mocked(sendCheck).mockResolvedValue(check('trade_licence', 'pending'));
    await renderPage();
    const licence = await row('Trade licence');
    const field = within(licence).getByLabelText('Licence number');

    await user.type(field, 'BBMP–TL–२०२४');
    await user.upload(within(licence).getByLabelText('Trade licence file'), pdf());
    await user.click(within(licence).getByRole('button', { name: 'Send' }));
    expect(within(licence).getByRole('alert')).toHaveTextContent(
      'Use English letters and numbers, with spaces, / . or - between them.',
    );
    expect(sendCheck).not.toHaveBeenCalled();

    await user.clear(field);
    await user.type(field, 'BBMP–TL–118');
    await user.upload(within(licence).getByLabelText('Trade licence file'), pdf());
    await user.click(within(licence).getByRole('button', { name: 'Send' }));
    expect(sendCheck).toHaveBeenCalledWith(
      BUSINESS.id,
      'trade_licence',
      expect.any(File),
      'BBMP-TL-118',
    );
  });

  test('an older reload landing late does not undo a newer send', async () => {
    const user = userEvent.setup();
    let finishFirst: (value: ProviderVerificationChecks) => void = () => undefined;
    const both = summary([check('identity', 'pending'), check('gstin', 'pending')]);
    vi.mocked(myChecks)
      .mockResolvedValueOnce(summary([]))
      .mockReturnValueOnce(new Promise((done) => (finishFirst = done)))
      .mockResolvedValueOnce(both);
    vi.mocked(sendCheck)
      .mockResolvedValueOnce(check('identity', 'pending'))
      .mockResolvedValueOnce(check('gstin', 'pending'));
    await renderPage();

    const pan = await row('PAN card');
    await user.type(within(pan).getByLabelText('PAN number'), 'ABCDE1234F');
    await user.upload(within(pan).getByLabelText('PAN card file'), pdf());
    await user.click(within(pan).getByRole('button', { name: 'Send' }));
    const gstin = await row('GSTIN');
    await user.type(within(gstin).getByLabelText('GSTIN'), '29ABCDE1234F1Z5');
    await user.upload(within(gstin).getByLabelText('GSTIN file'), pdf('gst.pdf'));
    await user.click(within(gstin).getByRole('button', { name: 'Send' }));
    await within(gstin).findByRole('status');

    // The first reload read the database before the GSTIN went in.
    finishFirst(summary([check('identity', 'pending')]));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(await row('GSTIN')).toHaveTextContent('With our team');
  });
});
