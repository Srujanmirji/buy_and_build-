import { describe, expect, test, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { SellerWizardLayout } from '../components/SellerWizardLayout';
import { ReviewStep } from '../components/steps/ReviewStep';
import { EMPTY_SELLER_APPLICATION } from '../empty-application';
import { wizardSteps } from '../wizard-steps';

vi.mock('../seller.api', () => ({
  fetchMyApplicationDocuments: vi.fn().mockResolvedValue([]),
}));

const layout = (isMaterials: boolean, step: Parameters<typeof SellerWizardLayout>[0]['activeStep']) =>
  render(
    <MemoryRouter>
      <SellerWizardLayout
        steps={wizardSteps({ isMaterials, isOrdering: false })}
        activeStep={step}
        onNavigateStep={vi.fn()}
        onSaveAndContinueLater={vi.fn()}
      >
        <p>step</p>
      </SellerWizardLayout>
    </MemoryRouter>,
  );

describe('the wizard progress', () => {
  test('never goes backwards when choosing materials adds steps', () => {
    const before = layout(false, 'selling-type');
    const sellingType = Number(/(\d+)% Completed/.exec(before.container.textContent ?? '')?.[1]);
    before.unmount();

    const after = layout(true, 'identity');
    const identity = Number(/(\d+)% Completed/.exec(after.container.textContent ?? '')?.[1]);

    expect(identity).toBeGreaterThan(sellingType);
    // Counted from the steps there are: never "Step 4 of 6" in a wizard with eight.
    expect(screen.getByText('Step 3 of 8')).toBeInTheDocument();
  });

  test('names the current step beside the count, for phones, where the list is not shown', () => {
    layout(true, 'identity');
    expect(screen.getByText('Step 3 of 8')).toHaveTextContent(/^Step 3 of 8: \S/);
  });

  test('is 0% on the first step and 100% on the last', () => {
    const first = layout(true, 'account');
    expect(first.container).toHaveTextContent('0% Completed');
    first.unmount();
    expect(layout(true, 'status').container).toHaveTextContent('100% Completed');
  });
});

describe('Review', () => {
  const review = () =>
    render(
      <ReviewStep
        application={{
          ...EMPTY_SELLER_APPLICATION,
          selling: { selectedTypes: ['materials'] },
          listing: {
            pincodes: ['580020'],
            products: [
              { skuId: 's1', name: 'Cement', brand: 'UltraTech', unit: 'bag', priceText: '365', stockText: '1000', dispatchText: '0' },
            ],
          },
        }}
        steps={wizardSteps({ isMaterials: true, isOrdering: false })}
        onEditStep={vi.fn()}
        onSubmitForReview={vi.fn()}
        onBack={vi.fn()}
      />,
    );

  test('shows the stock given for each product, and tells the seller buyers see their price', () => {
    review();

    expect(screen.getByText(/Cement · 1000 bag in stock · dispatch same day/)).toBeInTheDocument();
    expect(screen.getByText(/see your price \(with GST\), stock and dispatch/)).toBeInTheDocument();
    expect(screen.queryByText(/never your exact price/)).toBeNull();
  });

  test('links the Terms of Service, and asks to agree to nothing that does not exist', () => {
    review();

    const confirm = screen.getByText(/I agree to the/).closest('label') as HTMLElement;
    expect(within(confirm).getByRole('link', { name: 'Terms of Service' })).toHaveAttribute('href', '/terms');
    expect(confirm).not.toHaveTextContent('Seller Agreement');
  });
});
