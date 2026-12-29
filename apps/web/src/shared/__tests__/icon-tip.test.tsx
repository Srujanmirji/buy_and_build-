import { expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { ShortlistButton } from '../components/ShortlistButton';
import { SignInDialog } from '../components/SignInDialog';

test('icon buttons carry a name that shows on hover and keyboard focus', () => {
  render(
    <MemoryRouter>
      <ShortlistButton listingCode="PROP-2026-000001" title="Corner plot" />
      <SignInDialog isOpen onClose={vi.fn()} title="Sign in" onSignedIn={vi.fn()} />
    </MemoryRouter>,
  );

  for (const [name, tip] of [
    ['Save Corner plot', 'Save'],
    ['Close', 'Close'],
  ]) {
    const button = screen.getByRole('button', { name, hidden: true });
    expect(button).toHaveAttribute('data-tip', tip);
    expect(button).toHaveClass('[@media(hover:hover)]:hover:after:block', 'focus-visible:after:block');
  }
});
