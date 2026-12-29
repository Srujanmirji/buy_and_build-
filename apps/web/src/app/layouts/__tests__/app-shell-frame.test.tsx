import { describe, expect, test } from 'vitest';
import { render, screen } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { AppShell } from '../AppShell';

describe('the page frame', () => {
  test('keeps the footer below the first screen while a page fills in', () => {
    render(
      <RouterProvider
        router={createMemoryRouter([
          { element: <AppShell />, children: [{ path: '/', element: <p>Page</p> }] },
        ])}
      />,
    );
    expect(screen.getByRole('main')).toHaveClass('min-h-[100svh]');
  });
});
