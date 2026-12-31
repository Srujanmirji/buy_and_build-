import { beforeEach, describe, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { AdminPremium } from '@buybuild/contracts/types';
import { ApiError } from '../../../shared/api/problem';
import * as client from '../admin.api';
import { DeliveryAreasView } from '../components/DeliveryAreasView';
import { PremiumSettingsView } from '../components/PremiumSettingsView';

const PREMIUM: AdminPremium = {
  isEnabled: true,
  pricePaise: 49_900,
  freeTrialMonths: 3,
  freeMonthlyReveals: 5,
  memberMonthlyReveals: 50,
  isBillingEnabled: false,
  isOwnerBillingEnabled: false,
  ownerPricePaise: 49_900,
  previousPricePaise: null,
  priceChangedAt: null,
  updatedAt: '2026-12-15T00:00:00.000Z',
};

const type = (label: RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => vi.restoreAllMocks());

describe('Premium settings', () => {
  const save = () =>
    fireEvent.click(screen.getByRole('button', { name: 'Save membership settings' }));

  test('puts each message on its own field and focuses the first', async () => {
    vi.spyOn(client, 'fetchAdminPremium').mockResolvedValue(PREMIUM);
    const put = vi.spyOn(client, 'saveAdminPremium');
    render(<PremiumSettingsView />);
    await waitFor(() => expect(screen.getByLabelText(/^Price per month/)).toHaveValue('499'));

    type(/^Free months/, '1.5');
    type(/per account per month/, '0');
    type(/per paying member/, '');
    type(/^Owner plan price/, '-1');
    save();

    const months = screen.getByLabelText(/^Free months/);
    expect(months).toBeInvalid();
    expect(months).toHaveFocus();
    expect(months).toHaveAccessibleDescription('Free months must be a whole number, or zero.');
    // The help already on this field is still read out with the message.
    expect(screen.getByLabelText(/per account per month/)).toHaveAccessibleDescription(
      /Applies at once.*between 1 and 1,000/,
    );
    expect(screen.getByLabelText(/per paying member/)).toHaveAccessibleDescription(
      /for members must be a whole number/,
    );
    expect(screen.getByLabelText(/^Owner plan price/)).toHaveAccessibleDescription(
      /owner plan’s monthly price/,
    );
    expect(screen.getByLabelText(/^Price per month/)).toBeValid();
    expect(put).not.toHaveBeenCalled();
  });

  test('takes a message away when its field is changed, and blank free months save as none', async () => {
    vi.spyOn(client, 'fetchAdminPremium').mockResolvedValue(PREMIUM);
    const put = vi.spyOn(client, 'saveAdminPremium').mockResolvedValue(PREMIUM);
    render(<PremiumSettingsView />);
    const price = await screen.findByLabelText(/^Price per month/);
    await waitFor(() => expect(price).toHaveValue('499'));

    type(/^Price per month/, '');
    type(/^Free months/, '');
    save();
    expect(price).toHaveAccessibleDescription('Enter the monthly price in rupees.');

    type(/^Price per month/, '599');
    expect(price).toBeValid();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    save();

    await waitFor(() =>
      expect(put).toHaveBeenCalledWith(
        expect.objectContaining({ pricePaise: 59_900, freeTrialMonths: 0 }),
      ),
    );
  });
});

describe('Delivery areas', () => {
  const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save area' }));

  test('puts each message on its own field and focuses the first', async () => {
    vi.spyOn(client, 'fetchDeliveryAreas').mockResolvedValue([]);
    const put = vi.spyOn(client, 'setDeliveryArea');
    render(<DeliveryAreasView />);
    await screen.findByTestId('delivery-areas-empty');

    type(/^Pincode/, '58003');
    type(/^Free above/, 'two thousand');
    save();

    const pincode = screen.getByLabelText('Pincode');
    expect(pincode).toBeInvalid();
    expect(pincode).toHaveFocus();
    expect(pincode).toHaveAccessibleDescription('Enter a six-digit pincode.');
    expect(screen.getByLabelText(/^Delivery fee/)).toHaveAccessibleDescription(
      'Enter the delivery fee in rupees.',
    );
    expect(screen.getByLabelText(/^Free above/)).toHaveAccessibleDescription(
      'Enter an amount in rupees, or leave it blank.',
    );

    type(/^Pincode/, '580030');
    expect(pincode).toBeValid();
    expect(put).not.toHaveBeenCalled();
  });

  test('saves with the free-delivery amount left blank', async () => {
    vi.spyOn(client, 'fetchDeliveryAreas').mockResolvedValue([]);
    const put = vi.spyOn(client, 'setDeliveryArea').mockResolvedValue(undefined as never);
    render(<DeliveryAreasView />);
    await screen.findByTestId('delivery-areas-empty');

    type(/^Pincode/, '580030');
    type(/^Delivery fee/, '0');
    save();

    await waitFor(() =>
      expect(put).toHaveBeenCalledWith('580030', {
        baseFeePaise: 0,
        freeAbovePaise: null,
        isServiceable: true,
      }),
    );
  });

  test('shows the server’s answer about a pincode on the pincode field', async () => {
    vi.spyOn(client, 'fetchDeliveryAreas').mockResolvedValue([]);
    vi.spyOn(client, 'setDeliveryArea').mockRejectedValue(
      new ApiError(404, '999999 is not an Indian pincode.', 'UNKNOWN_PINCODE'),
    );
    render(<DeliveryAreasView />);
    await screen.findByTestId('delivery-areas-empty');

    type(/^Pincode/, '999999');
    type(/^Delivery fee/, '250');
    save();

    const pincode = screen.getByLabelText('Pincode');
    await waitFor(() =>
      expect(pincode).toHaveAccessibleDescription('999999 is not an Indian pincode.'),
    );
    expect(pincode).toHaveFocus();
  });
});
