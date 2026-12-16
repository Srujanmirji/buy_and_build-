import { afterEach, describe, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { SellerApplicationCard } from '../../admin/components/SellerApplicationCard';
import * as adminClient from '../../admin/admin.api';
import { DeliveryAreasStep } from '../components/steps/DeliveryAreasStep';
import { ProductsStep } from '../components/steps/ProductsStep';
import { EMPTY_SELLER_APPLICATION } from '../empty-application';
import * as client from '../seller.api';
import { isStepDone, stepAfter, stepBefore, wizardSteps } from '../wizard-steps';

/**
 * The enquiry-first seller signup: a materials applicant says where they
 * deliver and what they sell (from our catalogue only), and is live the
 * moment our team approves them.
 */

afterEach(() => vi.restoreAllMocks());

const CEMENT = {
  id: '11111111-1111-4111-8111-111111111111',
  skuCode: 'mat-101',
  name: 'UltraTech Super Cement',
  category: 'cement',
  categoryName: 'Cement',
  brand: 'UltraTech',
  specification: '50kg bag',
  unit: 'bag',
  gstRateBp: 2800,
  myOfferId: null,
  myPricePaise: null,
  myInStock: null,
  myStockQty: null,
};
const STEEL = { ...CEMENT, id: '22222222-2222-4222-8222-222222222222', skuCode: 'mat-201', name: 'JSW TMT 12mm', brand: 'JSW', unit: 'kg' };

describe('the steps', () => {
  test('a materials applicant gives delivery areas and products; no bank details while ordering is off', () => {
    const names = wizardSteps({ isMaterials: true, isOrdering: false }).map((step) => step.name);
    expect(names).toEqual(['account', 'selling-type', 'identity', 'business', 'areas', 'products', 'review', 'status']);
  });

  test('bank details come back with ordering, after products', () => {
    const names = wizardSteps({ isMaterials: true, isOrdering: true }).map((step) => step.name);
    expect(names.slice(4, 8)).toEqual(['areas', 'products', 'bank', 'review']);
  });

  test('a services applicant skips the materials steps', () => {
    const steps = wizardSteps({ isMaterials: false, isOrdering: false });
    expect(steps.map((step) => step.name)).toEqual(['account', 'selling-type', 'identity', 'review', 'status']);
    expect(stepAfter(steps, 'identity')).toBe('review');
    expect(stepBefore(steps, 'review')).toBe('identity');
  });

  test('steps before the current one are done, and all of them at Status', () => {
    const steps = wizardSteps({ isMaterials: true, isOrdering: false });
    expect(isStepDone(steps, 'areas', 'products')).toBe(true);
    expect(isStepDone(steps, 'products', 'areas')).toBe(false);
    expect(isStepDone(steps, 'review', 'status')).toBe(true);
  });
});

describe('Delivery areas', () => {
  test('takes several pincodes at once, folds repeats, and refuses one that is not a pincode', () => {
    const onNext = vi.fn();
    render(<DeliveryAreasStep onNext={onNext} onBack={vi.fn()} onSaveDraft={vi.fn()} />);

    fireEvent.change(screen.getByLabelText('Pincode'), { target: { value: '580020, 580021 580020' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    fireEvent.change(screen.getByLabelText('Pincode'), { target: { value: '58002' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));

    expect(screen.getByRole('alert')).toHaveTextContent('58002 is not a pincode');
    const list = screen.getByRole('list', { name: 'Your delivery pincodes' });
    expect(within(list).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['580020', '580021']);

    fireEvent.click(screen.getByRole('button', { name: /Save & Continue/ }));
    expect(onNext).toHaveBeenCalledWith(['580020', '580021']);
  });

  test('needs at least one pincode', () => {
    const onNext = vi.fn();
    render(<DeliveryAreasStep onNext={onNext} onBack={vi.fn()} onSaveDraft={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /Save & Continue/ }));

    expect(onNext).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Add at least one pincode');
  });
});

describe('Products & prices', () => {
  const catalogue = () =>
    vi.spyOn(client, 'fetchApplicantProducts').mockResolvedValue({
      items: [CEMENT, STEEL],
      total: 2,
      page: 1,
      limit: 20,
      myOfferCount: 0,
    });

  test('lists only our catalogue, with no way to add a product of their own', async () => {
    catalogue();
    render(<ProductsStep onNext={vi.fn()} onBack={vi.fn()} onSaveDraft={vi.fn()} />);

    expect(await screen.findByText('UltraTech Super Cement')).toBeInTheDocument();
    expect(screen.getByText('JSW TMT 12mm')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /new product|own product|create/i })).toBeNull();
  });

  test('every chosen product needs a price, before GST', async () => {
    catalogue();
    const onNext = vi.fn();
    render(<ProductsStep onNext={onNext} onBack={vi.fn()} onSaveDraft={vi.fn()} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Add UltraTech Super Cement' }));
    expect(screen.getByRole('button', { name: 'UltraTech Super Cement added' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: /Save & Continue/ }));
    expect(onNext).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Enter your price for UltraTech Super Cement');

    fireEvent.change(
      screen.getByLabelText('Your price for UltraTech Super Cement, per bag, before GST'),
      { target: { value: '365.50' } },
    );
    fireEvent.click(screen.getByRole('button', { name: /Save & Continue/ }));

    expect(onNext).toHaveBeenCalledWith([
      { skuId: CEMENT.id, name: 'UltraTech Super Cement', brand: 'UltraTech', unit: 'bag', priceText: '365.50' },
    ]);
  });

  test('needs at least one product', async () => {
    catalogue();
    const onNext = vi.fn();
    render(<ProductsStep onNext={onNext} onBack={vi.fn()} onSaveDraft={vi.fn()} />);
    await screen.findByText('UltraTech Super Cement');

    fireEvent.click(screen.getByRole('button', { name: /Save & Continue/ }));

    expect(onNext).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Choose at least one product');
  });

  test('says so when the catalogue cannot be loaded, and tries again', async () => {
    const fetch = vi
      .spyOn(client, 'fetchApplicantProducts')
      .mockRejectedValueOnce(new Error('Could not load the product list.'))
      .mockResolvedValue({ items: [CEMENT], total: 1, page: 1, limit: 20, myOfferCount: 0 });
    render(<ProductsStep onNext={vi.fn()} onBack={vi.fn()} onSaveDraft={vi.fn()} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('UltraTech Super Cement')).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

test('the application sends product ids and prices in paise, and no names', async () => {
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(
      JSON.stringify({
        referenceNumber: 'BNB-SELLER-2026-1',
        status: 'submitted',
        sellerTypes: ['materials'],
        businessName: 'Dharwad Traders',
        submittedAt: '2026-12-15T09:00:00.000Z',
        reviewerFeedback: null,
      }),
      { status: 201, headers: { 'Content-Type': 'application/json' } },
    ),
  );

  await client.submitSellerApplication({
    ...EMPTY_SELLER_APPLICATION,
    selling: { selectedTypes: ['materials'] },
    listing: {
      pincodes: ['580020'],
      products: [{ skuId: CEMENT.id, name: 'UltraTech Super Cement', brand: 'UltraTech', unit: 'bag', priceText: '365.50' }],
    },
  });

  const body = JSON.parse(String(fetchSpy.mock.calls[0]?.[1]?.body)) as Record<string, unknown>;
  expect(body.listing).toEqual({ pincodes: ['580020'], offers: [{ skuId: CEMENT.id, pricePaise: 36550 }] });
});

test('the admin sees what goes live on approval, with exact prices', async () => {
  vi.spyOn(adminClient, 'fetchApplicationDocuments').mockResolvedValue([]);
  render(
    <SellerApplicationCard
      application={{
        id: '33333333-3333-4333-8333-333333333333',
        referenceNumber: 'BNB-SELLER-2026-1',
        status: 'submitted',
        sellerTypes: ['materials'],
        businessName: 'Dharwad Traders',
        businessType: null,
        gstin: null,
        primaryCity: null,
        aadhaarLast4: '4921',
        bankAccountLast4: null,
        applicantName: 'Ravi',
        applicantPhone: '+919800000001',
        submittedAt: '2026-12-15T09:00:00.000Z',
        listing: {
          pincodes: ['580020', '580021'],
          products: [{ skuId: CEMENT.id, name: 'UltraTech Super Cement', unit: 'bag', pricePaise: 36500 }],
        },
      }}
      onDecide={vi.fn()}
    />,
  );

  const listing = screen.getByTestId('application-listing');
  expect(listing).toHaveTextContent('Delivers to 2: 580020, 580021');
  expect(listing).toHaveTextContent('UltraTech Super Cement');
  expect(listing).toHaveTextContent('₹365 / bag');
  await waitFor(() => expect(adminClient.fetchApplicationDocuments).toHaveBeenCalled());
});
