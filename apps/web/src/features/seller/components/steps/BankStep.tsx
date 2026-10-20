import { useState } from 'react';
import { Input } from '@buybuild/ui/Input';
import { Button } from '@buybuild/ui/Button';
import type { SellerBankForm } from '../../types';
import { DocumentUpload } from '../../../../shared/components/DocumentUpload';
import { SELLER_DOCUMENTS } from '../../seller.api';
import { MarketplaceIcon } from '../../../../shared/components/MarketplaceIcon';

interface BankStepProps {
  initialData?: SellerBankForm;
  onNext: (data: SellerBankForm) => void;
  onBack: () => void;
  onSaveDraft: (data: SellerBankForm) => void;
}

/**
 * A step opened without saved data starts empty.
 *
 * This held a mock application — a masked account number, an HDFC IFSC and
 * a fake cancelled cheque — so a seller whose draft had not loaded saw
 * somebody else's bank details pre-filled.
 */
const EMPTY_BANK: SellerBankForm = {
  accountHolderName: '',
  bankName: '',
  accountNumber: '',
  confirmAccountNumber: '',
  ifscCode: '',
  accountType: 'Current',
  documents: {},
};

export function BankStep({ initialData, onNext, onBack, onSaveDraft }: BankStepProps) {
  const [formData, setFormData] = useState<SellerBankForm>(initialData ?? EMPTY_BANK);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (!formData.accountHolderName.trim()) {
      errs.accountHolderName = 'Account holder name is required';
    }
    if (!formData.bankName.trim()) errs.bankName = 'Bank name is required';
    if (!formData.accountNumber || formData.accountNumber.length < 8) {
      errs.accountNumber = 'Valid account number is required';
    }
    if (!formData.ifscCode || formData.ifscCode.length < 11) {
      errs.ifscCode = 'Valid 11-digit IFSC code is required (e.g. HDFC0000123)';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (validate()) {
      onNext(formData);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6" data-testid="step-bank">
      <div className="border-b border-slate-200 pb-4">
        <div className="flex items-center gap-2 text-xs font-bold text-brand-ink mb-1">
          <span>Step 5 of 6</span>
          <span>•</span>
          <span>Settlement Account Details</span>
        </div>
        <h2 className="font-heading font-black text-2xl text-slate-900">Bank Account Details</h2>
        <p className="text-xs text-slate-500 font-medium mt-1">
          Enter your registered bank details for construction material order payouts and
          settlements.
        </p>
      </div>

      <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-200 text-emerald-950 text-xs font-semibold flex items-center gap-3">
        <MarketplaceIcon name="lock" className="h-4 w-4 shrink-0" />
        <p>
          Your bank details are used only for eligible seller settlements and will be reviewed
          securely by Buy &amp; Build compliance.
        </p>
      </div>

      <div className="p-5 bg-white rounded-xl border border-slate-200 space-y-4">
        <div>
          <label
            htmlFor="accountHolderName"
            className="block text-xs font-bold text-slate-800 mb-1"
          >
            Account Holder Name *{' '}
            <span className="text-slate-400 font-normal">(Must match GSTIN/Business Name)</span>
          </label>
          <Input
            id="accountHolderName"
            value={formData.accountHolderName}
            onChange={(e) => setFormData({ ...formData, accountHolderName: e.target.value })}
            placeholder="Sterling Building Materials LLP"
          />
          {errors.accountHolderName && (
            <p className="text-xs text-rose-600 font-semibold mt-1">{errors.accountHolderName}</p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="bankName" className="block text-xs font-bold text-slate-800 mb-1">
              Bank Name *
            </label>
            <Input
              id="bankName"
              value={formData.bankName}
              onChange={(e) => setFormData({ ...formData, bankName: e.target.value })}
              placeholder="HDFC Bank"
            />
            {errors.bankName && (
              <p className="text-xs text-rose-600 font-semibold mt-1">{errors.bankName}</p>
            )}
          </div>

          <div>
            <label htmlFor="ifscCode" className="block text-xs font-bold text-slate-800 mb-1">
              IFSC Code *
            </label>
            <Input
              id="ifscCode"
              value={formData.ifscCode}
              onChange={(e) => setFormData({ ...formData, ifscCode: e.target.value })}
              placeholder="HDFC0000123"
            />
            {errors.ifscCode && (
              <p className="text-xs text-rose-600 font-semibold mt-1">{errors.ifscCode}</p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="accountNumber" className="block text-xs font-bold text-slate-800 mb-1">
              Account Number *{' '}
              <span className="text-slate-400 font-normal">(Masked for security)</span>
            </label>
            <Input
              id="accountNumber"
              value={formData.accountNumber}
              onChange={(e) => setFormData({ ...formData, accountNumber: e.target.value })}
              placeholder="•••• •••• 8890"
            />
            {errors.accountNumber && (
              <p className="text-xs text-rose-600 font-semibold mt-1">{errors.accountNumber}</p>
            )}
          </div>

          <div>
            <label htmlFor="accountType" className="block text-xs font-bold text-slate-800 mb-1">
              Account Type *
            </label>
            <select
              id="accountType"
              value={formData.accountType}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  accountType: e.target.value as 'Current' | 'Savings',
                })
              }
              className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              <option value="Current">Current Account</option>
              <option value="Savings">Savings Account</option>
            </select>
          </div>
        </div>

        <DocumentUpload
          api={SELLER_DOCUMENTS}
          kinds={[{ kind: 'bank_proof', label: 'Cancelled cheque or bank statement' }]}
        />
      </div>

      <div className="flex items-center justify-between pt-6 border-t border-slate-200">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onBack}
          className="text-xs font-bold"
        >
          ← Back
        </Button>

        <div className="flex gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onSaveDraft(formData)}
            className="text-xs font-bold"
          >
            Save Draft
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            className="text-xs font-black bg-amber-500 hover:bg-amber-600 text-brand-ink px-6 border-none"
          >
            Continue to Review →
          </Button>
        </div>
      </div>
    </form>
  );
}
