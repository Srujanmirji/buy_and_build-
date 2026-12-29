import { describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { LocationPickerModal } from '../components/LocationPickerModal';

describe('the location picker', () => {
  test('its close button is a 44px target', () => {
    render(<LocationPickerModal isOpen onClose={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Close location modal' })).toHaveClass(
      'min-h-[44px]',
      'min-w-[44px]',
    );
  });
});
