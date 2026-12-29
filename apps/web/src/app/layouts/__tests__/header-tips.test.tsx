import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, test } from 'vitest';
import { Header } from '../Header';

test('the category buttons show the same name they are announced by', () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <Header />
      </MemoryRouter>
    </QueryClientProvider>,
  );

  for (const name of ['Browse property categories', 'Browse service categories']) {
    expect(screen.getByRole('button', { name })).toHaveAttribute('data-tip', name);
  }
});
