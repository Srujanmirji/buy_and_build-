import { expect, test } from 'vitest';
import { render } from '@testing-library/react';

import { ReviewStep } from '../components/steps/ReviewStep';
import type { SellerApplication } from '../types';

/** The Privacy Policy says typed Aadhaar numbers are masked wherever shown back. */
test('the review screen shows only the last four digits of the Aadhaar and account numbers', () => {
  const application = {
    account: { fullName: 'Ravi', mobile: '9800000101' },
    identity: { aadhaarNumber: '2345 6789 0123' },
    bank: { bankName: 'SBI', accountHolderName: 'Ravi', accountNumber: '00112233445566', ifscCode: 'SBIN0000001' },
    declarations: { accurateInfo: false, sellerTerms: false },
    selling: { selectedTypes: ['materials'] },
    business: null,
  } as unknown as SellerApplication;

  const { container } = render(
    <ReviewStep
      application={application}
      steps={[{ name: 'bank' }] as never}
      onEditStep={() => undefined}
      onSubmitForReview={() => undefined}
      onBack={() => undefined}
    />,
  );

  expect(container).toHaveTextContent('•••• •••• 0123');
  expect(container).toHaveTextContent('•••• 5566');
  expect(container.textContent).not.toMatch(/2345|6789|0011|2233/);
});
