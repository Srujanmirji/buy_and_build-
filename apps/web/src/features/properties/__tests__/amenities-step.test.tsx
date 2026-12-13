import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AmenitiesStep } from '../components/post/AmenitiesStep';
import { EMPTY_DRAFT, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';

// An agent is not offered the owner's verification card, so nothing here needs a signed-in user.
const AGENT: OwnerListingDraft = { ...EMPTY_DRAFT, role: 'agent', purpose: 'sale' };

const group = (name: string) => screen.queryByRole('group', { name: new RegExp(`^${name}`) });

describe('the amenities step (onboarding PR 5a)', () => {
  it('asks a flat its amenities, features, power backup, other rooms and views', () => {
    render(<AmenitiesStep draft={{ ...AGENT, propertyType: 'apartment' }} errors={{}} update={vi.fn()} />);
    for (const name of ['Amenities', 'Property features', 'Power backup', 'Other rooms', 'Overlooking']) {
      expect(group(name), name).toBeInTheDocument();
    }
    expect(screen.getByRole('heading', { name: 'Rooms and views' })).toBeInTheDocument();
    expect(group('Nearby')).not.toBeInTheDocument();
  });

  it('asks power backup straight after the amenities', () => {
    render(<AmenitiesStep draft={{ ...AGENT, propertyType: 'apartment' }} errors={{}} update={vi.fn()} />);
    const legends = screen.getAllByRole('group').map((fieldset) => fieldset.querySelector('legend')?.textContent ?? '');
    const at = legends.findIndex((legend) => legend.startsWith('Amenities'));
    expect(legends[at + 1]).toMatch(/^Power backup/);
  });

  it('asks a shop what it is close to, and nothing about rooms or views', () => {
    render(<AmenitiesStep draft={{ ...AGENT, category: 'commercial', propertyType: 'commercial_shop' }} errors={{}} update={vi.fn()} />);
    expect(group('Nearby')).toBeInTheDocument();
    expect(group('Power backup')).toBeInTheDocument();
    expect(group('Other rooms')).not.toBeInTheDocument();
    expect(group('Overlooking')).not.toBeInTheDocument();
  });

  it('asks a farmhouse its other rooms but not its views or power backup, and a warehouse neither', () => {
    const { unmount } = render(<AmenitiesStep draft={{ ...AGENT, propertyType: 'farmhouse' }} errors={{}} update={vi.fn()} />);
    expect(group('Other rooms')).toBeInTheDocument();
    expect(group('Overlooking')).not.toBeInTheDocument();
    expect(group('Power backup')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Rooms' })).toBeInTheDocument();
    unmount();
    render(<AmenitiesStep draft={{ ...AGENT, category: 'commercial', propertyType: 'warehouse' }} errors={{}} update={vi.fn()} />);
    expect(group('Power backup')).not.toBeInTheDocument();
    expect(group('Other rooms')).not.toBeInTheDocument();
  });

  it('shows an old plain power backup as unset, and replaces it with the level picked', async () => {
    const user = userEvent.setup();
    const update = vi.fn();
    render(
      <AmenitiesStep draft={{ ...AGENT, propertyType: 'apartment', amenities: ['gym', 'power_backup'] }} errors={{}} update={update} />,
    );
    const power = group('Power backup')!;
    for (const radio of power.querySelectorAll('input')) expect(radio).not.toBeChecked();
    await user.click(screen.getByRole('radio', { name: 'Full' }));
    expect(update).toHaveBeenLastCalledWith({ amenities: ['gym', 'power_backup_full'], noPowerBackup: false });
  });

  it('keeps None picked, and a tick in one group leaves the other groups alone', async () => {
    const user = userEvent.setup();
    const update = vi.fn();
    const draft = { ...AGENT, propertyType: 'apartment' as const, amenities: ['false_ceiling', 'power_backup_partial'] };
    const { unmount } = render(<AmenitiesStep draft={draft} errors={{}} update={update} />);
    expect(screen.getByRole('radio', { name: 'Partial' })).toBeChecked();
    await user.click(screen.getByRole('checkbox', { name: 'Gym' }));
    expect(update).toHaveBeenLastCalledWith({ amenities: ['false_ceiling', 'power_backup_partial', 'gym'] });
    await user.click(screen.getByRole('radio', { name: 'None' }));
    expect(update).toHaveBeenLastCalledWith({ amenities: ['false_ceiling'], noPowerBackup: true });
    unmount();
    // Kept on the draft, so going to another step and back still shows it.
    render(<AmenitiesStep draft={{ ...draft, amenities: ['false_ceiling'], noPowerBackup: true }} errors={{}} update={update} />);
    expect(screen.getByRole('radio', { name: 'None' })).toBeChecked();
  });
});
