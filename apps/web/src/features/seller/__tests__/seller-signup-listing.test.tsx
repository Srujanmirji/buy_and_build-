import { afterEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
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

describe('Choosing products in signup', () => {
  const OPC = { slug: 'opc', name: 'OPC', count: 1, subcategories: [{ slug: 'opc_53_grade', name: 'OPC 53 Grade', count: 1 }] };
  const SHELVES = [
    { slug: 'cement', name: 'Cement', count: 2, subcategories: [OPC] },
    { slug: 'steel', name: 'Steel & Metal', count: 1, subcategories: [] },
  ];
  const MM8 = {
    ...STEEL,
    id: '55555555-5555-4555-8555-555555555555',
    name: 'JSW TMT 8mm',
    category: 'steel',
    groupName: 'JSW Neosteel TMT',
    optionNames: ['Diameter'],
    optionValues: { Diameter: '8 mm' },
  };
  const PPC = { ...CEMENT, id: '77777777-7777-4777-8777-777777777777', name: 'ACC PPC' };
  const pageOf = (items: unknown[], total = items.length) => ({ items, total, page: 1, limit: 50, myOfferCount: 0 }) as never;
  const price = (name: string, unit = 'bag') => screen.getByLabelText(`Your price for ${name}, per ${unit}, without GST`);

  const start = (items: unknown[] = [CEMENT, PPC]) => {
    vi.spyOn(client, 'fetchSellerShelves').mockResolvedValue(SHELVES);
    const fetchProducts = vi.spyOn(client, 'fetchApplicantProducts').mockResolvedValue(pageOf(items));
    const onNext = vi.fn();
    render(<ProductsStep onNext={onNext} onBack={vi.fn()} onSaveDraft={vi.fn()} />, { wrapper: MemoryRouter });
    return { fetchProducts, onNext };
  };
  const openCement = async () => fireEvent.click(await screen.findByRole('button', { name: /^Cement/ }));

  test('every category is there to open, and nothing is listed until one is', async () => {
    const { fetchProducts } = start();
    const categories = await screen.findByTestId('picker-categories');
    expect(within(categories).getAllByRole('button').map((each) => each.textContent)).toEqual(['Cement2 products', 'Steel & Metal1 product']);
    expect(fetchProducts).not.toHaveBeenCalled();
    // Nothing to write, and no product of their own to add.
    expect(screen.queryByRole('button', { name: /new product|own product|create/i })).toBeNull();
  });

  test('products are ticked, then priced with stock and dispatch', async () => {
    const { onNext } = start([CEMENT, MM8]);
    await openCement();
    fireEvent.click(await screen.findByRole('checkbox', { name: /UltraTech Super Cement/ }));
    // An option is named by its product and size.
    fireEvent.click(screen.getByRole('checkbox', { name: /JSW Neosteel TMT · 8 mm/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue with 2 products' }));

    fireEvent.change(screen.getByLabelText('Days to dispatch every product'), { target: { value: '2' } });
    fireEvent.change(price('UltraTech Super Cement'), { target: { value: '365.50' } });
    fireEvent.change(screen.getByLabelText('Stock of UltraTech Super Cement, in bag'), { target: { value: '400' } });
    fireEvent.change(price('JSW Neosteel TMT · 8 mm', 'kg'), { target: { value: '62' } });
    fireEvent.click(screen.getByRole('button', { name: /Save & Continue/ }));

    expect(onNext).toHaveBeenCalledWith([
      expect.objectContaining({ skuId: CEMENT.id, priceText: '365.50', stockText: '400', dispatchText: '2' }),
      expect.objectContaining({ skuId: MM8.id, priceText: '62', stockText: '', dispatchText: '2' }),
    ]);
  });

  test('a category narrows to a sub-category, then a type inside it', async () => {
    const { fetchProducts } = start();
    await openCement();
    const asked = (subcategory: string | undefined) =>
      waitFor(() => expect(fetchProducts).toHaveBeenLastCalledWith(expect.objectContaining({ category: 'cement', subcategory }), expect.any(AbortSignal)));
    await asked(undefined);
    fireEvent.click(screen.getByRole('button', { name: 'OPC (1)' }));
    await asked('opc');
    fireEvent.click(screen.getByRole('button', { name: 'OPC 53 Grade (1)' }));
    await asked('opc_53_grade');
    // Each newer search cancelled the one before it.
    expect(fetchProducts.mock.calls.map(([, signal]) => signal?.aborted)).toEqual([true, true, false]);
  });

  test('"Select all" takes the whole shelf, beyond the page on screen, and the category counts them', async () => {
    const { fetchProducts } = start();
    fetchProducts.mockImplementation((query) => Promise.resolve(pageOf(query?.limit === 100 ? [CEMENT, PPC, STEEL] : [CEMENT], 3)));
    await openCement();
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Select all 3' }));
    expect(await screen.findByRole('button', { name: 'Continue with 3 products' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'All categories' }));
    expect(screen.getByRole('button', { name: /^Cement/ })).toHaveTextContent('3 selected');
  });

  test('a missing price is pointed at, or left for later', async () => {
    const { onNext } = start([CEMENT]);
    await openCement();
    fireEvent.click(await screen.findByRole('checkbox', { name: /UltraTech Super Cement/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue with 1 product' }));

    fireEvent.click(screen.getByRole('button', { name: /Save & Continue/ }));
    expect(onNext).not.toHaveBeenCalled();
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('1 product has no price yet');
    // Just above the buttons, not at the top of the list.
    expect(alert.nextElementSibling).toContainElement(screen.getByRole('button', { name: /Save & Continue/ }));
    expect(price('UltraTech Super Cement')).toHaveFocus();

    fireEvent.click(screen.getByRole('button', { name: "I'll add prices later" }));
    expect(onNext).toHaveBeenCalledWith([expect.objectContaining({ skuId: CEMENT.id, priceText: '' })]);
  });

  test('a price or dispatch time that makes no sense is refused, even for later', async () => {
    const { onNext } = start([CEMENT]);
    await openCement();
    fireEvent.click(await screen.findByRole('checkbox', { name: /UltraTech Super Cement/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue with 1 product' }));
    fireEvent.change(screen.getByLabelText('Days to dispatch UltraTech Super Cement'), { target: { value: '90' } });
    fireEvent.click(screen.getByRole('button', { name: "I'll add prices later" }));
    expect(onNext).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('0 to 60 days');
  });

  test('needs at least one product', async () => {
    const { onNext } = start();
    await screen.findByTestId('picker-categories');
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(onNext).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Choose at least one product');
  });

  test('says so when the categories or products cannot be loaded, and tries again', async () => {
    start();
    vi.mocked(client.fetchSellerShelves).mockReset().mockRejectedValueOnce(new Error('Could not load the categories.')).mockResolvedValue(SHELVES);
    vi.mocked(client.fetchApplicantProducts).mockRejectedValueOnce(new Error('Could not load the product list.'));
    cleanup();
    render(<ProductsStep onNext={vi.fn()} onBack={vi.fn()} onSaveDraft={vi.fn()} />, { wrapper: MemoryRouter });

    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    await openCement();
    expect(await screen.findByText('Could not load the product list.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('UltraTech Super Cement')).toBeInTheDocument();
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
      products: [
        { skuId: CEMENT.id, name: 'UltraTech Super Cement', brand: 'UltraTech', unit: 'bag', priceText: '365.50' },
        { skuId: STEEL.id, name: 'JSW TMT 12mm', brand: 'JSW', unit: 'kg', priceText: '' },
      ],
    },
  });

  const body = JSON.parse(String(fetchSpy.mock.calls[0]?.[1]?.body)) as Record<string, unknown>;
  expect(body.listing).toEqual({
    pincodes: ['580020'],
    // The one with no price is sent too, to wait in the shop.
    offers: [
      { skuId: CEMENT.id, pricePaise: 36550, stockQty: null, dispatchDays: null },
      { skuId: STEEL.id, pricePaise: null, stockQty: null, dispatchDays: null },
    ],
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
