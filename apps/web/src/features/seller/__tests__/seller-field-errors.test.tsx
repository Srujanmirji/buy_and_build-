import { describe, expect, test } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BankStep } from '../components/steps/BankStep';

describe('a seller step that cannot go on', () => {
  test('says why beside each field, aloud, and links it to the field', async () => {
    const user = userEvent.setup();
    render(<BankStep onNext={() => {}} onBack={() => {}} onSaveDraft={() => {}} />);

    await user.click(screen.getByRole('button', { name: /Continue/ }));

    expect(screen.getAllByRole('alert').map((alert) => alert.textContent)).toContain(
      'Bank name is required',
    );
    const field = screen.getByLabelText(/Bank Name/);
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field).toHaveAccessibleDescription('Bank name is required');
  });
});
