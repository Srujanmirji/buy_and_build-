import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, test } from 'vitest';
import { LoginForm } from '../components/LoginForm';

// jsdom paints nothing, so the full colour (4.5:1 in both themes) is read from its class.
test('the example number on the sign-in page has the full placeholder colour', () => {
  render(
    <MemoryRouter>
      <LoginForm onLoginSuccess={() => undefined} />
    </MemoryRouter>,
  );
  expect(screen.getByPlaceholderText('98450 12345')).toHaveClass('placeholder:text-on-surface-variant');
});
