import { expect, test } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { MaterialsPage } from '../routes/MaterialsPage';

// jsdom lays nothing out, so this holds the rule a short screen (400% zoom) relies on.
test('on a short screen the materials search bar scrolls with the page', () => {
  render(
    <MemoryRouter>
      <MaterialsPage />
    </MemoryRouter>,
  );

  expect(screen.getByTestId('materials-page').querySelector('header')).toHaveClass(
    '[@media(max-height:275px)]:relative',
  );
});
