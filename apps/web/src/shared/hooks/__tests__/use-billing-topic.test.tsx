import { render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Premium } from '@buybuild/contracts/types';
import { ContactPage } from '../../../features/legal/routes/ContactPage';
import { SupportPage } from '../../../features/support/routes/SupportPage';
import { stubPremium } from '../../../test/premiumTestUtils';
import { resetPremiumCache } from '../../api/premium.api';

const ordering = vi.hoisted(() => ({ isOn: false }));
vi.mock('../../lib/materials-ordering', () => ({
  get MATERIALS_ORDERING() {
    return ordering.isOn;
  },
}));

afterEach(() => {
  ordering.isOn = false;
  resetPremiumCache();
  vi.restoreAllMocks();
});

const FORMS = [
  { page: 'Support', Page: SupportPage, field: 'Topic / Category', topic: 'Billing & Payments' },
  {
    page: 'Contact',
    Page: ContactPage,
    field: 'What is this about?',
    topic: 'Billing, invoicing, or subscription',
  },
];

describe.each(FORMS)('the $page form’s billing topic', ({ Page, field, topic }) => {
  function renderForm(premium: Partial<Premium>) {
    stubPremium(premium);
    render(
      <MemoryRouter>
        <Page />
      </MemoryRouter>,
    );
    return within(screen.getByLabelText(field));
  }

  it('is left out while nothing can be paid for, even with membership shown as free', async () => {
    const options = renderForm({ isEnabled: true });
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());
    // Lets the answer reach the page before looking for what it must not add.
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(options.getAllByRole('option').length).toBeGreaterThan(4);
    expect(options.queryByRole('option', { name: topic })).not.toBeInTheDocument();
  });

  it.each([{ isPurchasable: true }, { isOwnerPurchasable: true }])(
    'is offered once a membership is on sale (%o)',
    async (premium) => {
      expect(await renderForm(premium).findByRole('option', { name: topic })).toBeInTheDocument();
    },
  );

  it('is offered once materials can be ordered', () => {
    ordering.isOn = true;
    expect(renderForm({}).getByRole('option', { name: topic })).toBeInTheDocument();
  });
});
