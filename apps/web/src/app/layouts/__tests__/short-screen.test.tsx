import { readFileSync } from 'node:fs';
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
  // Short enough to leave the field being typed in showing above it, and focus scrolls there.
  expect(screen.getByRole('complementary', { name: 'Cookie consent' })).toHaveClass(
    '[@media(max-height:275px)]:max-h-[45dvh]',
  );
  expect(readFileSync('src/styles/global.css', 'utf8')).toContain(
    "html:has(aside[aria-label='Cookie consent'])",
  );
  expect(screen.getByRole('banner')).toHaveClass('[@media(max-height:275px)]:!relative');
  expect(screen.getByRole('navigation', { name: 'Mobile Navigation' })).toHaveClass(
    '[@media(max-height:275px)]:relative',
  );
});

test('the account link is named once, whatever its tip shows', () => {
  render(
    <MemoryRouter>
      <MobileHeader />
    </MemoryRouter>,
  );

  const link = screen.getByRole('link', { name: 'Sign in' });
  expect(link.querySelector('[data-tip="Sign in"]')).toHaveAttribute('aria-hidden', 'true');
});
