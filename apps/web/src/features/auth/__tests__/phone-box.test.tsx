import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, test } from 'vitest';
import { SignInDialog } from '../../../shared/components/SignInDialog';
import { LoginForm } from '../components/LoginForm';

// jsdom paints nothing, so the full colour (4.5:1 in both themes) is read from its class.
test.each([
  ['page', <LoginForm key="page" onLoginSuccess={() => undefined} />],
  ['pop-up', <SignInDialog key="pop-up" isOpen title="Sign in" onClose={() => undefined} onSignedIn={() => undefined} />],
])('the example number on the sign-in %s has the full placeholder colour', (_name, form) => {
  render(<MemoryRouter>{form}</MemoryRouter>);
  expect(screen.getByPlaceholderText('98450 12345')).toHaveClass('placeholder:text-on-surface-variant');
});
