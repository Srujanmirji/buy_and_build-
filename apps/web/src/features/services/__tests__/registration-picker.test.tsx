import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { expect, it } from 'vitest';
import { ProviderServicePicker } from '../components/ProviderServicePicker';

function Picker() {
  const [nicheId, setNicheId] = useState('');
  const [category, setCategory] = useState('');
  return (
    <ProviderServicePicker
      nicheId={nicheId}
      category={category}
      available={new Set(['plumbers', 'masonry', 'clean_bathroom'])}
      loading={false}
      onNicheChange={(value) => {
        setNicheId(value);
        setCategory('');
      }}
      onServiceChange={setCategory}
    />
  );
}

it('shows all section icons, reveals category services, and clears the old selection when changing sections', async () => {
  const user = userEvent.setup();
  render(<Picker />);
  expect(
    within(screen.getByRole('group', { name: 'Main service sections' })).getAllByRole('button'),
  ).toHaveLength(7);
  const sections = within(screen.getByRole('group', { name: 'Main service sections' }));
  expect(sections.getByRole('button', { name: 'Automobile/Vehicle Services' })).toBeVisible();
  expect(sections.queryByRole('button', { name: /^Other$/ })).not.toBeInTheDocument();
  await user.click(sections.getByRole('button', { name: 'Book Tickets' }));
  expect(screen.getByRole('group', { name: /Book Tickets — main service/ })).toBeVisible();
  await user.click(sections.getByRole('button', { name: 'Build and Repair' }));
  expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Construction Workers' }));
  expect(screen.getByRole('radio', { name: /General Labour/ })).toBeDisabled();
  await user.click(screen.getByRole('radio', { name: 'Plumber' }));
  expect(screen.queryByRole('radio', { name: 'Plumber' })).not.toBeInTheDocument();
  expect(screen.getByText('Plumber', { selector: 'strong' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Construction Workers' }));
  expect(screen.getByRole('radio', { name: 'Plumber' })).toBeChecked();
  await user.click(screen.getByRole('button', { name: 'Home Hygiene' }));
  expect(screen.queryByRole('radio', { name: 'Plumber' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'House Keeping / Cleaning' }));
  expect(screen.getByRole('radio', { name: 'Bathroom / Toilet Cleaning' })).toBeEnabled();
});
