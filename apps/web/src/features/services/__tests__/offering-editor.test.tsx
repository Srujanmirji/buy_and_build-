import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';

import type { ServiceOffering } from '@buybuild/contracts/types';
import { OfferingEditor } from '../components/OfferingEditor';

const OFFERING: ServiceOffering = {
  id: '9b2f1c4e-0000-4000-8000-0000000000f1',
  providerId: '9b2f1c4e-0000-4000-8000-0000000000e1',
  providerCode: 'SRV-2026-000001',
  providerName: 'Hubli Plumbing Works',
  serviceId: 'plumbers',
  title: 'Tap inspection',
  pricePaise: 15000,
  unit: 'visit',
  inclusions: 'Inspect and diagnose the tap',
  pincodes: ['580021', '580020'],
  isActive: true,
  slots: [],
};

const open = async (run = vi.fn().mockResolvedValue(undefined)) => {
  const view = render(<OfferingEditor offering={OFFERING} save={run} />);
  await userEvent.click(screen.getByText('Edit package'));
  return Object.assign(run, { rerender: view.rerender });
};

const replace = async (label: string, value: string) => {
  const input = screen.getByLabelText(label, { exact: false });
  await userEvent.clear(input);
  if (value) await userEvent.type(input, value);
  return input;
};

describe('editing a package in place', () => {
  afterEach(cleanup);

  test('sends only the changed fields, as a PUT to the package', async () => {
    const run = await open();
    await replace('Price per unit', '180');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(run).toHaveBeenCalledWith({ pricePaise: 18000 });
    expect(await screen.findByText('Saved. New bookings use these terms.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Nothing has changed yet.')).toBeInTheDocument();
    expect(run).toHaveBeenCalledTimes(1);
  });

  test('a package that changed underneath keeps its new values unless the owner edits them', async () => {
    const run = await open();
    run.rerender(
      <OfferingEditor offering={{ ...OFFERING, title: 'Tap and valve check' }} save={run} />,
    );
    await replace('Price per unit', '180');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(run).toHaveBeenCalledWith({ pricePaise: 18000 });
  });

  test('only the editor being saved says it is saving', async () => {
    let finish = () => {};
    const run = await open(vi.fn(() => new Promise<void>((resolve) => (finish = resolve))));
    await replace('Price per unit', '180');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled();
    finish();
    expect(await screen.findByRole('button', { name: 'Save changes' })).toBeEnabled();
    expect(run).toHaveBeenCalledTimes(1);
  });

  test('pincodes are compared as a list, so reformatting them sends nothing', async () => {
    const run = await open();
    await replace('Serviceable pincodes', '580021,   580020');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(run).not.toHaveBeenCalled();
    expect(await screen.findByText('Nothing has changed yet.')).toBeInTheDocument();
  });

  test('shows the server’s error inline and keeps what was typed', async () => {
    const run = vi.fn().mockRejectedValue(new Error('No such service record.'));
    await open(run);
    const title = await replace('Package title', 'Tap and valve check');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No such service record.');
    expect(title).toHaveValue('Tap and valve check');
  });

  test.each([
    ['Package title', 'Call 9876543210', /phone numbers/],
    ['Package title', 'ab', 'Enter at least 3 characters.'],
    ['Price per unit', '0', 'Enter a price above ₹0, to the paisa.'],
    ['Price per unit', '12.345', 'Enter a price above ₹0, to the paisa.'],
    ['Price per unit', '20000000.01', 'Enter a price up to ₹2,00,00,000.'],
    ['Serviceable pincodes', '58002', 'Enter 6-digit pincodes, separated by commas.'],
    ['Serviceable pincodes', '', 'Enter 6-digit pincodes, separated by commas.'],
  ])(
    '%s set to "%s" is refused at the field, and nothing is sent',
    async (label, value, message) => {
      const run = await open();
      const input = await replace(label, value);
      await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
      expect(await screen.findByText(message)).toBeInTheDocument();
      expect(input).toHaveFocus();
      expect(run).not.toHaveBeenCalled();
    },
  );
});
