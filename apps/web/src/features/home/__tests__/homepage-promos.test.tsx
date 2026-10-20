import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { HomePage } from '../routes/HomePage';
import { requestedHosts } from '../../../test/premiumTestUtils';

describe('Homepage', () => {
  test('the homepage shows no pop-up and no third-party brand as a partner', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <HomePage />
      </MemoryRouter>,
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    for (const brand of [/UltraTech/, /Prestige/, /Sobha/, /HDFC/, /Tata Tiscon/, /Bosch/]) {
      expect(screen.queryByText(brand)).not.toBeInTheDocument();
    }
  });

  test('no third-party request is introduced', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    render(
      <MemoryRouter initialEntries={['/']}>
        <HomePage />
      </MemoryRouter>,
    );

    expect(requestedHosts(fetchSpy).filter((host) => host !== 'same-origin')).toEqual([]);
    fetchSpy.mockRestore();
  });
});
