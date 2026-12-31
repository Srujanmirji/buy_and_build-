import { describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReviewStep } from '../components/post/ReviewStep';
import { EMPTY_DRAFT, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';

/** The review step asks each listing type only what it has (onboarding PR 6b). */
const RENT_FLAT: OwnerListingDraft = {
  ...EMPTY_DRAFT,
  role: 'owner',
  propertyType: 'apartment',
  state: 'Karnataka',
};

function renderReview(draft: OwnerListingDraft, update = vi.fn(), onEdit = vi.fn()) {
  render(
    <ReviewStep
      draft={draft}
      errors={{}}
      update={update}
      onEdit={onEdit}
      isSending={false}
      earlier={[{ step: 'basics', title: 'What are you listing?', summary: 'Owner · Rent out · Flat / Apartment' }]}
    />,
  );
  return { update, onEdit };
}

describe('the review step', () => {
  test('an owner\'s flat to rent: visits, who shows it, a second number and the owner\'s choices; no papers', () => {
    renderReview(RENT_FLAT);

    expect(screen.getByRole('group', { name: /When can people visit/ })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: /Who will show it/ })).toBeInTheDocument();
    expect(screen.getByLabelText(/Second contact number/)).toHaveAccessibleDescription(/only when they unlock your contact/);
    expect(screen.getByLabelText('Agents may contact me')).toBeChecked();
    expect(screen.getByLabelText("I'm listing this only on Buy N Build")).not.toBeChecked();
    expect(screen.queryByRole('heading', { name: 'Papers' })).not.toBeInTheDocument();
  });

  test('a sale in Karnataka asks the papers held and the khata', () => {
    renderReview({ ...RENT_FLAT, purpose: 'sale' });

    expect(screen.getByRole('heading', { name: 'Papers' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: /Documents I have/ })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Not applicable' })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: /RERA approved/ })).not.toBeInTheDocument();
  });

  test('a sale elsewhere is not asked a khata', () => {
    renderReview({ ...RENT_FLAT, purpose: 'sale', state: 'Maharashtra' });
    expect(screen.queryByRole('group', { name: /khata/ })).not.toBeInTheDocument();
  });

  test('a plot asks whether its layout is RERA approved, and nothing about showing it', () => {
    renderReview({ ...RENT_FLAT, purpose: 'sale', category: 'plot', propertyType: 'plot' });

    expect(screen.getByRole('group', { name: /Is the layout RERA approved/ })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: /Who will show it/ })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Second contact number/)).not.toBeInTheDocument();
  });

  test('a PG is not asked who shows it or a second number', () => {
    renderReview({ ...RENT_FLAT, category: 'pg', propertyType: 'pg' });
    expect(screen.queryByLabelText(/Second contact number/)).not.toBeInTheDocument();
  });

  test('nor is a flatmate listing', () => {
    renderReview({ ...RENT_FLAT, occupancy: 'flatmates' });
    expect(screen.queryByRole('group', { name: /Who will show it/ })).not.toBeInTheDocument();
  });

  test('an agent is not asked an owner\'s choices', () => {
    renderReview({ ...RENT_FLAT, role: 'agent', agentMandate: 'authorized_agent' });
    expect(screen.queryByLabelText('Agents may contact me')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Your choices' })).not.toBeInTheDocument();
  });

  test('times appear once a day is picked and any time of day is unticked', async () => {
    const user = userEvent.setup();
    const { update } = renderReview({ ...RENT_FLAT, visitDays: 'weekdays', visitAllDay: false });

    expect(screen.getByLabelText('From')).toHaveAttribute('type', 'time');
    expect(screen.getByLabelText('To')).toBeInTheDocument();
    await user.click(screen.getByLabelText('Any time of day'));
    expect(update).toHaveBeenCalledWith({ visitAllDay: true });
  });

  test('"Agents may contact me" is the old no-brokers answer, turned round', async () => {
    const user = userEvent.setup();
    const { update } = renderReview(RENT_FLAT);

    await user.click(screen.getByLabelText('Agents may contact me'));
    expect(update).toHaveBeenCalledWith({ noBrokerResponses: true });
  });

  test('reads back each earlier step with a way to edit it', async () => {
    const user = userEvent.setup();
    const { onEdit } = renderReview(RENT_FLAT);

    expect(screen.getByText('Owner · Rent out · Flat / Apartment')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Edit What are you listing?, from the summary' }));
    expect(onEdit).toHaveBeenCalledWith('basics');
  });
});
