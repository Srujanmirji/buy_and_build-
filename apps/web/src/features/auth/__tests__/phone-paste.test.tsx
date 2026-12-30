import { expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { LoginForm } from '../components/LoginForm';
import { SignInDialog } from '../../../shared/components/SignInDialog';
import * as otp from '../../../shared/api/otp-auth.api';

// Cut to its first ten digits, 919000000001 is somebody else's valid number.
const PASTED = ['919000000001', '+91 90000 00001', '09000000001'];

test.each(PASTED)('the sign-in page keeps the whole number when %s is pasted', async (pasted) => {
  const user = userEvent.setup();
  const { container } = render(<LoginForm onLoginSuccess={vi.fn()} />, { wrapper: MemoryRouter });
  const phone = container.querySelector('#phoneInput') as HTMLInputElement;

  await user.click(phone);
  await user.paste(pasted);

  expect(phone).toHaveValue('9000000001');
});

test.each(PASTED)('the sign-in pop-up keeps the whole number when %s is pasted', async (pasted) => {
  const user = userEvent.setup();
  render(<SignInDialog isOpen onClose={vi.fn()} title="Sign in" onSignedIn={vi.fn()} />, {
    wrapper: MemoryRouter,
  });
  const phone = screen.getByLabelText('Phone number');

  await user.click(phone);
  await user.paste(pasted);

  expect(phone).toHaveValue('9000000001');
});

test('the resend button on the sign-in page is a 44px target', async () => {
  const user = userEvent.setup();
  vi.spyOn(otp, 'sendPhoneOtp').mockResolvedValue(undefined);
  const { container } = render(<LoginForm onLoginSuccess={vi.fn()} />, { wrapper: MemoryRouter });

  await user.type(container.querySelector('#phoneInput') as HTMLInputElement, '9000000001{Enter}');

  expect(await screen.findByRole('button', { name: /Resend code/ })).toHaveClass('min-h-[44px]');
});
