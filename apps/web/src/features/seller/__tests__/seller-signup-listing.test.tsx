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

  test('an applicant who is not selling materials skips the materials steps', () => {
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

describe('Products with options in signup', () => {
  const TMT = {
    ...CEMENT,
    unit: 'kg',
    brand: 'JSW',
    groupId: '44444444-4444-4444-8444-444444444444',
    groupName: 'JSW Neosteel TMT Fe 550D',
    optionNames: ['Diameter'],
  };
  const MM8 = { ...TMT, id: '55555555-5555-4555-8555-555555555555', name: 'JSW TMT 8mm', optionValues: { Diameter: '8 mm' } };
  const MM10 = { ...TMT, id: '66666666-6666-4666-8666-666666666666', name: 'JSW TMT 10mm', optionValues: { Diameter: '10 mm' } };

  test('options sit under one product to tick, each priced with its own stock and dispatch time', async () => {
    vi.spyOn(client, 'fetchApplicantProducts').mockResolvedValue({
      items: [MM8, MM10, CEMENT],
      total: 3,
      page: 1,
      limit: 20,
      myOfferCount: 0,
    });
    const onNext = vi.fn();
    render(<ProductsStep onNext={onNext} onBack={vi.fn()} onSaveDraft={vi.fn()} />);

    const group = await screen.findByTestId('catalogue-group');
    expect(within(group).getByText('JSW Neosteel TMT Fe 550D')).toBeInTheDocument();
    expect(within(group).getByText('2 options · choose the ones you stock')).toBeInTheDocument();
    fireEvent.click(within(group).getByRole('button', { name: 'Add JSW Neosteel TMT Fe 550D 8 mm' }));
    expect(within(group).getByRole('button', { name: 'JSW Neosteel TMT Fe 550D 8 mm added' })).toBeDisabled();

    const name = 'JSW Neosteel TMT Fe 550D · 8 mm';
    fireEvent.change(screen.getByLabelText(`Your price for ${name}, per kg, without GST`), { target: { value: '62' } });
    fireEvent.change(screen.getByLabelText(`Stock of ${name}, in kg`), { target: { value: '5000' } });
    fireEvent.change(screen.getByLabelText(`Days to dispatch ${name}`), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: /Save & Continue/ }));

    expect(onNext).toHaveBeenCalledWith([
      expect.objectContaining({ skuId: MM8.id, optionLabel: name, priceText: '62', stockText: '5000', dispatchText: '2' }),
    ]);
  });

  test('Add all takes every option of a product at once', async () => {
    vi.spyOn(client, 'fetchApplicantProducts').mockResolvedValue({ items: [MM8, MM10], total: 2, page: 1, limit: 20, myOfferCount: 0 });
    render(<ProductsStep onNext={vi.fn()} onBack={vi.fn()} onSaveDraft={vi.fn()} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Add every option of JSW Neosteel TMT Fe 550D' }));

    expect(screen.getByText('Your products (2)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add every option of JSW Neosteel TMT Fe 550D' })).toBeDisabled();
  });

  test('the options chosen are one table under their product, a row each', async () => {
    vi.spyOn(client, 'fetchApplicantProducts').mockResolvedValue({ items: [MM8, CEMENT, MM10], total: 3, page: 1, limit: 20, myOfferCount: 0 });
    render(<ProductsStep onNext={vi.fn()} onBack={vi.fn()} onSaveDraft={vi.fn()} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Add JSW Neosteel TMT Fe 550D 8 mm' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add UltraTech Super Cement' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add JSW Neosteel TMT Fe 550D 10 mm' }));

    // Added apart, listed together.
    const group = screen.getByTestId('chosen-group');
    expect(group).toHaveTextContent('JSW Neosteel TMT Fe 550D · 2 options');
    expect(within(group).getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual(['8 mm', '10 mm']);
    expect(within(group).getByLabelText('Your price for JSW Neosteel TMT Fe 550D · 10 mm, per kg, without GST')).toBeInTheDocument();
  });

  test('a missing price is said by the button, with the cursor put in that box', async () => {
    vi.spyOn(client, 'fetchApplicantProducts').mockResolvedValue({ items: [MM8, MM10], total: 2, page: 1, limit: 20, myOfferCount: 0 });
    render(<ProductsStep onNext={vi.fn()} onBack={vi.fn()} onSaveDraft={vi.fn()} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Add every option of JSW Neosteel TMT Fe 550D' }));
    fireEvent.change(screen.getByLabelText('Your price for JSW Neosteel TMT Fe 550D · 8 mm, per kg, without GST'), {
      target: { value: '62' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save & Continue/ }));

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Enter your price for JSW Neosteel TMT Fe 550D · 10 mm');
    // Just above the buttons, not at the top of the list.
    expect(alert.nextElementSibling).toContainElement(screen.getByRole('button', { name: /Save & Continue/ }));
    expect(screen.getByLabelText('Your price for JSW Neosteel TMT Fe 550D · 10 mm, per kg, without GST')).toHaveFocus();
  });

  test('a dispatch time over 60 days is refused', async () => {
    vi.spyOn(client, 'fetchApplicantProducts').mockResolvedValue({ items: [CEMENT], total: 1, page: 1, limit: 20, myOfferCount: 0 });
    const onNext = vi.fn();
    render(<ProductsStep onNext={onNext} onBack={vi.fn()} onSaveDraft={vi.fn()} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Add UltraTech Super Cement' }));
    fireEvent.change(screen.getByLabelText('Your price for UltraTech Super Cement, per bag, without GST'), { target: { value: '365' } });
    fireEvent.change(screen.getByLabelText('Days to dispatch UltraTech Super Cement'), { target: { value: '90' } });
    fireEvent.click(screen.getByRole('button', { name: /Save & Continue/ }));

    expect(onNext).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('0 to 60 days');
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

  test('every chosen product needs a price, without GST', async () => {
    catalogue();
    const onNext = vi.fn();
    render(<ProductsStep onNext={onNext} onBack={vi.fn()} onSaveDraft={vi.fn()} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Add UltraTech Super Cement' }));
    expect(screen.getByRole('button', { name: 'UltraTech Super Cement added' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: /Save & Continue/ }));
    expect(onNext).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Enter your price for UltraTech Super Cement');

    fireEvent.change(
      screen.getByLabelText('Your price for UltraTech Super Cement, per bag, without GST'),
      { target: { value: '365.50' } },
    );
    fireEvent.click(screen.getByRole('button', { name: /Save & Continue/ }));

    expect(onNext).toHaveBeenCalledWith([
      {
        skuId: CEMENT.id,
        name: 'UltraTech Super Cement',
        brand: 'UltraTech',
        unit: 'bag',
        gstRateBp: 2800,
        priceText: '365.50',
        stockText: '',
        dispatchText: '',
      },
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

test('stock and dispatch typed in signup are sent as whole numbers', async () => {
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
      products: [
        { skuId: CEMENT.id, name: 'x', brand: 'y', unit: 'bag', priceText: '365', stockText: '400', dispatchText: '0' },
      ],
    },
  });

  const body = JSON.parse(String(fetchSpy.mock.calls[0]?.[1]?.body)) as { listing: unknown };
  expect(body.listing).toEqual({
    pincodes: ['580020'],
    offers: [{ skuId: CEMENT.id, pricePaise: 36500, stockQty: 400, dispatchDays: 0 }],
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
  expect(body.listing).toEqual({
    pincodes: ['580020'],
    offers: [{ skuId: CEMENT.id, pricePaise: 36550, stockQty: null, dispatchDays: null }],
  });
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
