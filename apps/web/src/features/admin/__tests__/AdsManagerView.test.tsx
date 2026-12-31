import { beforeEach, describe, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AdminAd } from '@buybuild/contracts/types';
import { ApiError } from '../../../shared/api/problem';
import { AdsManagerView } from '../components/AdsManagerView';
import * as client from '../ads-admin.api';

const ad = (over: Partial<AdminAd> = {}): AdminAd => ({
  id: '11111111-1111-4111-8111-111111111111',
  placement: 'property_detail_sidebar',
  advertiserName: 'Acme Homes',
  headline: 'Homes near Vidyanagar',
  ctaLabel: 'See homes',
  targetUrl: 'https://acme.example',
  city: null,
  startsAt: '2026-12-01T00:00:00.000Z',
  endsAt: '2026-12-31T00:00:00.000Z',
  isActive: true,
  imageUrl: '/v1/ads/1/image?v=a',
  status: 'live',
  impressions: 200,
  clicks: 5,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  ...over,
});

/** An upload that ends only when it is cancelled. */
const hanging: typeof client.setAdImage = (_id, _file, signal) =>
  new Promise((_resolve, reject) => signal?.addEventListener('abort', () => reject(signal.reason)));

/** Fills in a new ad, sends it with a picture and cancels the picture. */
async function createThenCancel() {
  const user = userEvent.setup();
  render(<AdsManagerView />);
  await user.click(await screen.findByRole('button', { name: 'New ad' }));
  await user.type(screen.getByLabelText('Advertiser'), 'Acme Homes');
  await user.type(screen.getByLabelText('Headline'), 'Homes near you');
  await user.type(screen.getByLabelText('Button text'), 'See homes');
  await user.type(screen.getByLabelText('Link (https only)'), 'acme.example');
  const file = new File(['x'], 'ad.png', { type: 'image/png' });
  await user.upload(screen.getByLabelText(/^Image/), file);
  await user.click(screen.getByRole('button', { name: 'Create ad' }));
  await user.click(await screen.findByRole('button', { name: 'Cancel upload' }));
  return { user, file };
}

describe('Ads manager', () => {
  beforeEach(() => vi.restoreAllMocks());

  test('shows a loading list, then each ad with its status and results', async () => {
    let resolve: (ads: AdminAd[]) => void = () => undefined;
    vi.spyOn(client, 'fetchAdminAds').mockReturnValue(new Promise((done) => (resolve = done)));
    render(<AdsManagerView />);

    expect(screen.getByRole('list', { name: 'Loading ads' })).toHaveAttribute('aria-busy', 'true');
    resolve([ad(), ad({ id: '2', headline: 'Paused one', status: 'paused', isActive: false, city: 'Pune' })]);

    const rows = within(await screen.findByRole('list', { name: 'Ads' })).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByText('Live')).toBeInTheDocument();
    expect(within(rows[0]!).getByText(/200 views · 5 clicks · 2\.5% click rate/)).toBeInTheDocument();
    expect(within(rows[1]!).getByText(/Pune/)).toBeInTheDocument();
    expect(within(rows[1]!).getByRole('button', { name: 'Resume Paused one' })).toBeInTheDocument();
  });

  test('leaves an ad picture until it is near the screen', async () => {
    vi.spyOn(client, 'fetchAdminAds').mockResolvedValue([ad()]);
    const { container } = render(<AdsManagerView />);
    await screen.findByRole('list', { name: 'Ads' });
    expect(container.querySelector('img')).toHaveAttribute('loading', 'lazy');
  });

  test('says so when there are no ads', async () => {
    vi.spyOn(client, 'fetchAdminAds').mockResolvedValue([]);
    render(<AdsManagerView />);
    expect(await screen.findByText(/No ads yet/)).toBeInTheDocument();
  });

  test('a failed load can be retried', async () => {
    const fetchAds = vi
      .spyOn(client, 'fetchAdminAds')
      .mockRejectedValueOnce(new Error('Could not load ads.'))
      .mockResolvedValueOnce([ad()]);
    const user = userEvent.setup();
    render(<AdsManagerView />);

    expect(await screen.findByText('Could not load ads.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Homes near Vidyanagar')).toBeInTheDocument();
    expect(fetchAds).toHaveBeenCalledTimes(2);
  });

  test('pausing sends isActive false', async () => {
    vi.spyOn(client, 'fetchAdminAds').mockResolvedValue([ad()]);
    const update = vi.spyOn(client, 'updateAd').mockResolvedValue(ad({ isActive: false, status: 'paused' }));
    const user = userEvent.setup();
    render(<AdsManagerView />);

    await user.click(await screen.findByRole('button', { name: 'Pause Homes near Vidyanagar' }));
    expect(update).toHaveBeenCalledWith(ad().id, { isActive: false });
    expect(await screen.findByText('Paused.')).toBeInTheDocument();
  });

  test('creating needs an https link and an image, then saves both', async () => {
    vi.spyOn(client, 'fetchAdminAds').mockResolvedValue([]);
    const create = vi.spyOn(client, 'createAd').mockResolvedValue(ad({ id: 'new' }));
    const upload = vi.spyOn(client, 'setAdImage').mockResolvedValue(ad({ id: 'new' }));
    const user = userEvent.setup();
    render(<AdsManagerView />);

    await user.click(await screen.findByRole('button', { name: 'New ad' }));
    await user.selectOptions(screen.getByLabelText('Placement'), 'property_search_inline');
    await user.type(screen.getByLabelText('Advertiser'), 'Acme Homes');
    await user.type(screen.getByLabelText('Headline'), 'Homes near you');
    await user.type(screen.getByLabelText('Button text'), 'See homes');
    const link = screen.getByLabelText('Link (https only)');
    await user.clear(link);
    await user.type(link, 'javascript:alert(1)');
    await user.click(screen.getByRole('button', { name: 'Create ad' }));
    expect(link).toHaveAccessibleDescription('The link must start with https://.');
    expect(link).toHaveFocus();
    expect(create).not.toHaveBeenCalled();

    await user.clear(link);
    await user.type(link, 'https://acme.example');
    await user.click(screen.getByRole('button', { name: 'Create ad' }));
    expect(screen.getByLabelText(/^Image/)).toHaveAccessibleDescription(/Choose an image/);
    expect(screen.getByLabelText(/^Image/)).toHaveFocus();

    const file = new File(['x'], 'ad.png', { type: 'image/png' });
    await user.upload(screen.getByLabelText(/^Image/), file);
    await user.type(screen.getByLabelText(/City/), 'Hubballi');
    await user.click(screen.getByRole('button', { name: 'Create ad' }));

    await waitFor(() => expect(upload).toHaveBeenCalledWith('new', file, expect.any(AbortSignal)));
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        placement: 'property_search_inline',
        advertiserName: 'Acme Homes',
        targetUrl: 'https://acme.example',
        city: 'Hubballi',
      }),
    );
    expect(await screen.findByText('Ad created.')).toBeInTheDocument();
  });

  test('opening the form with the keyboard moves focus to its heading', async () => {
    vi.spyOn(client, 'fetchAdminAds').mockResolvedValue([ad()]);
    const user = userEvent.setup();
    render(<AdsManagerView />);

    (await screen.findByRole('button', { name: 'New ad' })).focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('heading', { name: 'New ad' })).toHaveFocus();
    await user.tab();
    expect(screen.getByLabelText('Placement')).toHaveFocus();

    screen.getByRole('button', { name: 'Cancel' }).focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('button', { name: 'New ad' })).toHaveFocus();

    await user.click(await screen.findByRole('button', { name: 'Edit Homes near Vidyanagar' }));
    expect(screen.getByRole('heading', { name: 'Edit “Homes near Vidyanagar”' })).toHaveFocus();
  });

  test('each mistake is said beside its field, and focus goes to the first one', async () => {
    vi.spyOn(client, 'fetchAdminAds').mockResolvedValue([]);
    const create = vi.spyOn(client, 'createAd').mockResolvedValue(ad());
    const user = userEvent.setup();
    render(<AdsManagerView />);

    await user.click(await screen.findByRole('button', { name: 'New ad' }));
    await user.type(screen.getByLabelText('Advertiser'), 'Acme Homes');
    fireEvent.change(screen.getByLabelText('Starts'), { target: { value: '2026-12-10T10:00' } });
    fireEvent.change(screen.getByLabelText('Ends'), { target: { value: '2026-12-09T10:00' } });
    await user.click(screen.getByRole('button', { name: 'Create ad' }));

    const headline = screen.getByLabelText('Headline');
    expect(headline).toHaveFocus();
    expect(headline).toBeInvalid();
    expect(headline).toHaveAccessibleDescription('Enter a headline.');
    expect(screen.getByLabelText('Button text')).toHaveAccessibleDescription('Enter the button text.');
    expect(screen.getByLabelText('Ends')).toHaveAccessibleDescription('The end must be after the start.');
    expect(screen.getByLabelText(/^Image/)).toHaveAccessibleDescription(/Choose an image/);
    expect(screen.getByLabelText('Advertiser')).not.toHaveAttribute('aria-invalid');
    expect(screen.getByLabelText('Starts')).not.toHaveAttribute('aria-invalid');
    expect(create).not.toHaveBeenCalled();

    await user.type(headline, 'Homes near you');
    expect(headline).not.toHaveAttribute('aria-invalid');
    expect(screen.queryByText('Enter a headline.')).not.toBeInTheDocument();
  });

  test('moving Starts takes back what was said about the order, not that Ends is empty', async () => {
    vi.spyOn(client, 'fetchAdminAds').mockResolvedValue([ad()]);
    const user = userEvent.setup();
    render(<AdsManagerView />);

    await user.click(await screen.findByRole('button', { name: 'Edit Homes near Vidyanagar' }));
    const starts = screen.getByLabelText('Starts');
    const ends = screen.getByLabelText('Ends');
    fireEvent.input(starts, { target: { value: '2027-02-10T10:00' } });
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(ends).toHaveAccessibleDescription('The end must be after the start.');
    fireEvent.input(starts, { target: { value: '2026-12-02T10:00' } });
    expect(ends).not.toHaveAttribute('aria-invalid');
    expect(screen.queryByText('The end must be after the start.')).not.toBeInTheDocument();

    fireEvent.input(ends, { target: { value: '' } });
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    fireEvent.input(starts, { target: { value: '2026-12-03T10:00' } });
    expect(ends).toHaveAccessibleDescription('Choose when the ad ends.');
  });

  test('an emptied date is asked for again', async () => {
    vi.spyOn(client, 'fetchAdminAds').mockResolvedValue([ad()]);
    const update = vi.spyOn(client, 'updateAd').mockResolvedValue(ad());
    const user = userEvent.setup();
    render(<AdsManagerView />);

    await user.click(await screen.findByRole('button', { name: 'Edit Homes near Vidyanagar' }));
    fireEvent.change(screen.getByLabelText('Ends'), { target: { value: '' } });
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getByLabelText('Ends')).toHaveFocus();
    expect(screen.getByLabelText('Ends')).toHaveAccessibleDescription('Choose when the ad ends.');
    expect(update).not.toHaveBeenCalled();
  });

  test('what the server says about the link is shown at the link', async () => {
    vi.spyOn(client, 'fetchAdminAds').mockResolvedValue([ad()]);
    vi.spyOn(client, 'updateAd').mockRejectedValue(
      new ApiError(400, 'The link must be a full https:// address.', 'INVALID_TARGET_URL'),
    );
    const user = userEvent.setup();
    render(<AdsManagerView />);

    await user.click(await screen.findByRole('button', { name: 'Edit Homes near Vidyanagar' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    const link = screen.getByLabelText('Link (https only)');
    await waitFor(() => expect(link).toHaveFocus());
    expect(link).toBeInvalid();
    expect(link).toHaveAccessibleDescription('The link must be a full https:// address.');
  });

  test.each([
    ['IMAGE_UNREADABLE', 'That photo could not be read. Try another one. Then save again.'],
    ['SERVICE_UNAVAILABLE', 'That photo could not be read. Try another one. Save again to send it.'],
  ])('a picture refused with %s is told apart from one that may go up next time', async (code, words) => {
    vi.spyOn(client, 'fetchAdminAds').mockResolvedValue([ad()]);
    vi.spyOn(client, 'updateAd').mockResolvedValue(ad());
    vi.spyOn(client, 'setAdImage').mockRejectedValue(
      new ApiError(400, 'That photo could not be read. Try another one.', code),
    );
    const user = userEvent.setup();
    render(<AdsManagerView />);

    await user.click(await screen.findByRole('button', { name: 'Edit Homes near Vidyanagar' }));
    await user.upload(screen.getByLabelText(/image/i), new File(['x'], 'a.jpg', { type: 'image/jpeg' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(words);
  });

  test('cancelling the picture keeps the form, and saving again changes the same ad', async () => {
    const saved = ad({ id: 'new', headline: 'Homes near you', imageUrl: null, status: 'needs_image' });
    vi.spyOn(client, 'fetchAdminAds').mockResolvedValue([ad({ id: 'other', headline: 'Another ad' }), saved]);
    const create = vi.spyOn(client, 'createAd').mockResolvedValue(saved);
    const update = vi.spyOn(client, 'updateAd').mockResolvedValue(saved);
    const upload = vi
      .spyOn(client, 'setAdImage')
      .mockImplementationOnce(hanging)
      .mockResolvedValueOnce(ad({ id: 'new' }));
    const { user, file } = await createThenCancel();

    expect(screen.getByText('Checking whether it was sent…')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel upload' })).not.toBeInTheDocument();
    const edit = screen.getByRole('button', { name: 'Edit Another ad' });
    expect(edit).toBeDisabled();
    expect(edit).toHaveAccessibleDescription('Checking whether it was sent…');

    const said = await screen.findByRole('alert', {}, { timeout: 4000 });
    expect(said).toHaveTextContent('Upload cancelled. The other details are saved.');
    await waitFor(() => expect(said).toHaveFocus());
    expect(screen.getByLabelText('Headline')).toHaveValue('Homes near you');
    expect(screen.getByLabelText('Link (https only)')).toHaveValue('https://acme.example');

    // Choosing no file after all: the ad has no picture yet, so one is still asked for.
    const picture = screen.getByLabelText(/^Image —/);
    expect(picture).toBeRequired();
    fireEvent.change(picture, { target: { files: [] } });
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(picture).toHaveAccessibleDescription(/Choose an image/);
    expect(update).not.toHaveBeenCalled();

    await user.upload(picture, file);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Saved.')).toBeInTheDocument();
    expect(create).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith('new', expect.objectContaining({ headline: 'Homes near you' }));
    expect(upload).toHaveBeenLastCalledWith('new', file, expect.any(AbortSignal));
  }, 10_000);

  test('a cancelled picture the server has anyway is said to be sent, and the list shows it', async () => {
    const saved = ad({ id: 'new', headline: 'Homes near you', imageUrl: null, status: 'needs_image' });
    vi.spyOn(client, 'fetchAdminAds')
      .mockResolvedValueOnce([])
      .mockResolvedValue([{ ...saved, imageUrl: '/v1/ads/new/image?v=b', status: 'live' }]);
    vi.spyOn(client, 'createAd').mockResolvedValue(saved);
    vi.spyOn(client, 'setAdImage').mockImplementation(hanging);
    await createThenCancel();

    const said = await screen.findByRole('alert');
    expect(said).toHaveTextContent('The picture was already sent');
    expect(said).not.toHaveTextContent('cancelled');
    await waitFor(() => expect(said).toHaveFocus());
    expect(await screen.findByText('Live')).toBeInTheDocument();
    expect(screen.getByLabelText(/^Replace image \(optional\)/)).not.toBeRequired();
    expect(screen.getByRole('button', { name: 'Pause Homes near you' })).toBeEnabled();
  });

  test('a cancelled picture nobody could ask about is left to be checked', async () => {
    const saved = ad({ id: 'new', headline: 'Homes near you', imageUrl: null, status: 'needs_image' });
    vi.spyOn(client, 'fetchAdminAds')
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(new Error('Could not load ads.'))
      .mockResolvedValue([saved]);
    vi.spyOn(client, 'createAd').mockResolvedValue(saved);
    vi.spyOn(client, 'setAdImage').mockImplementation(hanging);
    await createThenCancel();

    expect(await screen.findByRole('alert')).toHaveTextContent('Check in the list whether the picture was sent');
  });

  test('an ad opened without a picture can have its details changed', async () => {
    const bare = ad({ imageUrl: null, status: 'needs_image' });
    vi.spyOn(client, 'fetchAdminAds').mockResolvedValue([bare]);
    const update = vi.spyOn(client, 'updateAd').mockResolvedValue(bare);
    const user = userEvent.setup();
    render(<AdsManagerView />);

    await user.click(await screen.findByRole('button', { name: 'Edit Homes near Vidyanagar' }));
    expect(screen.getByLabelText(/^Image \(optional\)/)).not.toBeRequired();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Saved.')).toBeInTheDocument();
    expect(update).toHaveBeenCalledTimes(1);
  });

  test('deleting asks first and does nothing when declined', async () => {
    vi.spyOn(client, 'fetchAdminAds').mockResolvedValue([ad()]);
    const remove = vi.spyOn(client, 'deleteAd').mockResolvedValue();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    const user = userEvent.setup();
    render(<AdsManagerView />);

    const button = await screen.findByRole('button', { name: 'Delete Homes near Vidyanagar' });
    await user.click(button);
    expect(remove).not.toHaveBeenCalled();
    await user.click(button);
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(remove).toHaveBeenCalledWith(ad().id);
  });
});
