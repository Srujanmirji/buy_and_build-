import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, test } from 'vitest';
import { PropertiesMegaMenu } from '../PropertiesMegaMenu';
import { ServicesMegaMenu } from '../ServicesMegaMenu';

// jsdom has no layout, so the height each control asks for is read from its classes.
test.each([
  ['Properties', PropertiesMegaMenu, ['Buy', 'Rent', 'Sell', 'Help']],
  ['Services', ServicesMegaMenu, ['Hire', 'For Business', 'Help']],
])('every tab and link in the %s menu is 44px high', (_name, Menu, tabs) => {
  render(
    <MemoryRouter>
      <Menu selectedCity="Hubballi" isOpen onClose={() => undefined} />
    </MemoryRouter>,
  );

  for (const label of tabs) {
    const tab = screen.getByRole('button', { name: new RegExp(`^${label} ?[▴▾]$`) });
    expect(tab).toHaveClass('min-h-11');
    fireEvent.click(tab);

    const rows = screen.getAllByRole('listitem');
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      const link = within(row).queryByRole('link');
      if (link) expect(link).toHaveClass('flex', 'min-h-11');
      else {
        within(row).getByRole('button');
        expect(row.closest('ul')).toHaveClass('[&_button]:min-h-11');
      }
    }
  }
});
