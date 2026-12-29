import { afterEach, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { PlaceSuggestion } from '@buybuild/contracts/types';
import * as geo from '../api/geo.api';
import { LocationPickerModal } from '../components/LocationPickerModal';

const place = (label: string) =>
  ({ label, pincode: '580020', isDeliverable: true }) as PlaceSuggestion;

describe('the location picker', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  test('waits 300ms, cancels the older search and never shows its answer', async () => {
    vi.useFakeTimers();
    let answerOlder: (found: PlaceSuggestion[]) => void = () => undefined;
    const suggest = vi
      .spyOn(geo, 'suggestPlaces')
      .mockImplementationOnce(() => new Promise((resolve) => (answerOlder = resolve)))
      .mockResolvedValue([place('Newer place')]);
    render(<LocationPickerModal isOpen onClose={vi.fn()} />);
    const box = screen.getByPlaceholderText(/Search a city/);

    fireEvent.change(box, { target: { value: 'hu' } });
    act(() => vi.advanceTimersByTime(299));
    expect(suggest).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    const olderSignal = suggest.mock.calls[0][1];

    fireEvent.change(box, { target: { value: 'hub' } });
    expect(olderSignal?.aborted).toBe(true);
    await act(() => vi.advanceTimersByTimeAsync(300));
    await act(async () => answerOlder([place('Older place')]));

    expect(screen.getByText('Newer place')).toBeInTheDocument();
    expect(screen.queryByText('Older place')).not.toBeInTheDocument();
  });

  test('its close button is a 44px target', () => {
    render(<LocationPickerModal isOpen onClose={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Close location modal' })).toHaveClass(
      'min-h-[44px]',
      'min-w-[44px]',
    );
  });
});
