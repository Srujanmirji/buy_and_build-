/**
 * The payout account form's checks, the same rules the server applies, so an
 * agent sees what to fix before a code is texted rather than after.
 */
export interface PayoutAccountFields {
  accountName: string;
  accountNumber: string;
  confirmNumber: string;
  ifsc: string;
}

export type PayoutAccountErrors = Partial<Record<keyof PayoutAccountFields, string>>;

export const EMPTY_PAYOUT_ACCOUNT: PayoutAccountFields = {
  accountName: '',
  accountNumber: '',
  confirmNumber: '',
  ifsc: '',
};

const digitsOf = (value: string) => value.replace(/[\s-]/g, '');

export function payoutAccountErrors(fields: PayoutAccountFields): PayoutAccountErrors {
  const errors: PayoutAccountErrors = {};
  const name = fields.accountName.replace(/\s+/g, ' ').trim();
  const number = digitsOf(fields.accountNumber);

  if (name.length < 2 || name.length > 100 || /[0-9]/.test(name)) {
    errors.accountName = 'Enter the account holder’s name as the bank has it.';
  }
  if (!/^[0-9]{9,18}$/.test(number)) {
    errors.accountNumber = 'An account number is 9 to 18 digits.';
  } else if (digitsOf(fields.confirmNumber) !== number) {
    errors.confirmNumber = 'The two account numbers do not match.';
  }
  if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(fields.ifsc.trim().toUpperCase())) {
    errors.ifsc = 'An IFSC is 11 characters, like HDFC0001234.';
  }
  return errors;
}

/** What is sent: tidied, with the confirmation left out. */
export function toPayoutAccountRequest(fields: PayoutAccountFields) {
  return {
    accountName: fields.accountName.replace(/\s+/g, ' ').trim(),
    accountNumber: digitsOf(fields.accountNumber),
    ifsc: fields.ifsc.trim().toUpperCase(),
  };
}
