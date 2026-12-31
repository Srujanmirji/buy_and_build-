import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, test } from 'vitest';
import { Header } from '../Header';

function renderHeader() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <Header />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

describe.each([
  ['Browse property categories', /^Buy/],
  ['Browse service categories', /^Hire/],
])('the menu behind "%s"', (name, firstTab) => {
  const arrow = () => screen.getByRole('button', { name });

  test('stays open on the click that follows pointing at it, and closes on the next', async () => {
    const user = renderHeader();
    await user.click(arrow());
    expect(arrow()).toHaveAttribute('aria-expanded', 'true');
    await user.click(arrow());
    expect(arrow()).toHaveAttribute('aria-expanded', 'false');
    await user.click(arrow());
    expect(arrow()).toHaveAttribute('aria-expanded', 'true');
  });

  test('takes the keyboard in when opened with it, and gives it back to the arrow on Escape', async () => {
    const user = renderHeader();
    arrow().focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('button', { name: firstTab })).toHaveFocus();

    await user.tab();
    await user.keyboard('{Escape}');
    expect(arrow()).toHaveAttribute('aria-expanded', 'false');
    expect(arrow()).toHaveFocus();
  });

  test('leaves the focus alone when it is opened by pointing', async () => {
    const user = renderHeader();
    screen.getByRole('link', { name: 'Materials' }).focus();
    await user.hover(arrow());
    expect(screen.getByRole('button', { name: firstTab })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Materials' })).toHaveFocus();
  });
});
