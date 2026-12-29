import { afterEach, describe, expect, test, vi } from 'vitest';
import { useState } from 'react';
import { MemoryRouter } from 'react-router';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PlaceSuggestion } from '@buybuild/contracts/types';
import * as geo from '../api/geo.api';
import { LocationPickerModal } from '../components/LocationPickerModal';
import { SignInDialog } from '../components/SignInDialog';

const place = (label: string) =>
  ({ label, pincode: '580020', isDeliverable: true }) as PlaceSuggestion;

function Opener({ kind }: { kind: 'location' | 'sign-in' }) {
  const [isOpen, setIsOpen] = useState(false);
  const close = () => setIsOpen(false);
  return (
    <MemoryRouter>
      <button type="button" onClick={() => setIsOpen(true)}>
        Open
      </button>
      {kind === 'location' && <LocationPickerModal isOpen={isOpen} onClose={close} />}
      {/* Mounted only while open, as the save button does it. */}
      {kind === 'sign-in' && isOpen && (
        <SignInDialog isOpen onClose={close} title="Sign in" onSignedIn={close} />
      )}
    </MemoryRouter>
  );
}

test.each(['location', 'sign-in'] as const)(
  'the %s pop-up is a modal dialog that Escape closes, handing the keyboard back',
  async (kind) => {
    const user = userEvent.setup();
    const showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal');
    render(<Opener kind={kind} />);
    const opener = screen.getByRole('button', { name: 'Open' });

    await user.click(opener);
    expect(showModal).toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement);
    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
    showModal.mockRestore();
  },
);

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
