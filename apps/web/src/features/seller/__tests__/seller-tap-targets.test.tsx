import { describe, expect, test } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { SellerWizardLayout } from '../components/SellerWizardLayout';

describe('the seller wizard on a phone', () => {
  test('every button is at least 44px high', () => {
    render(
      <MemoryRouter>
        <SellerWizardLayout
          steps={[
            { name: 'account', label: 'Account', icon: 'user' },
            { name: 'identity', label: 'Identity', icon: 'user' },
          ]}
          activeStep="identity"
          onNavigateStep={() => {}}
          onSaveAndContinueLater={() => {}}
        >
          <p>Step</p>
        </SellerWizardLayout>
      </MemoryRouter>,
    );

    const buttons = screen.getAllByRole('button');
    expect(buttons.length).toBeGreaterThan(1);
    for (const button of buttons) expect(button.className).toMatch(/\bmin-h-11\b/);
  });
});
