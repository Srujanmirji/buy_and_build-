import { beforeEach, expect, test } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { StorageNotice } from '../../../shared/components/StorageNotice';
import { BottomNav } from '../BottomNav';
import { MobileHeader } from '../MobileHeader';

beforeEach(() => localStorage.clear());

// jsdom lays nothing out, so this holds the rules a short screen (400% zoom) relies on.
test('on a short screen the bars scroll with the page and the cookie box scrolls inside itself', () => {
  render(
    <MemoryRouter>
      <MobileHeader />
      <BottomNav />
      <StorageNotice />
    </MemoryRouter>,
  );

  expect(screen.getByRole('complementary', { name: 'Cookie consent' })).toHaveClass(
    'overflow-y-auto',
    'max-h-[calc(100dvh-6rem)]',
  );
  expect(screen.getByRole('banner')).toHaveClass('[@media(max-height:400px)]:!relative');
  expect(screen.getByRole('navigation', { name: 'Mobile Navigation' })).toHaveClass(
    '[@media(max-height:400px)]:relative',
  );
});
