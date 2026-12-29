import { describe, expect, test } from 'vitest';
import { render, screen } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { PropertyLayout } from '../../../features/properties/routes/PropertyLayout';
import { AppShell } from '../AppShell';

describe.each([
  ['AppShell', AppShell],
  ['PropertyLayout', PropertyLayout],
])('the page frame %s', (_name, Frame) => {
  test('keeps the footer below the first screen while a page fills in', () => {
    render(
      <RouterProvider
        router={createMemoryRouter([
          { element: <Frame />, children: [{ path: '/', element: <p>Page</p> }] },
        ])}
      />,
    );
    expect(screen.getByRole('main')).toHaveClass('min-h-[100svh]');
  });
});
