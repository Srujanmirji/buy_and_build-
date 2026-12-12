import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TagPicker } from '../components/post/TagPicker';

const SUGGESTIONS = ['Office', 'Clinic'];

function renderPicker(values: string[], onChange = vi.fn()) {
  render(
    <TagPicker
      name="ideal-for"
      legend="Good for"
      addLabel="Something else it is good for"
      suggestions={SUGGESTIONS}
      values={values}
      onChange={onChange}
    />,
  );
  return onChange;
}

describe('TagPicker', () => {
  it('ticks a suggestion whatever the case of the saved tag', () => {
    renderPicker(['office']);
    expect(screen.getByRole('checkbox', { name: 'Office' })).toBeChecked();
    expect(screen.queryByRole('button', { name: 'Remove office' })).not.toBeInTheDocument();
  });

  it('moves focus to the add field when a tag of the poster\'s own is removed', async () => {
    const onChange = renderPicker(['Office', 'Dance school']);
    await userEvent.click(screen.getByRole('button', { name: 'Remove Dance school' }));
    expect(onChange).toHaveBeenCalledWith(['Office']);
    expect(screen.getByLabelText(/Something else it is good for/)).toHaveFocus();
  });

  it('keeps the add field reachable at the limit and says why nothing is added', () => {
    renderPicker(Array.from({ length: 20 }, (_, index) => `Tag ${index}`));
    expect(screen.getByLabelText(/Something else it is good for/)).toBeEnabled();
    expect(screen.getAllByText('Up to 20. Remove one to add another.')).toHaveLength(2);
  });
});
