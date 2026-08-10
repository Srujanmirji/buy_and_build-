import { useState } from 'react';
import { Input } from '@buybuild/ui/Input';
import { Button } from '@buybuild/ui/Button';
import type { SellerBankForm, DocumentUpload } from '../../types';

interface BankStepProps {
  initialData?: SellerBankForm;
  onNext: (data: SellerBankForm) => void;
  onBack: () => void;
  onSaveDraft: (data: SellerBankForm) => void;
}

const DEFAULT_BANK: SellerBankForm = {
  accountHolderName: 'Sterling Building Materials LLP',
  bankName: 'HDFC Bank',
  accountNumber: '•••• •••• 8890',
  confirmAccountNumber: '•••• •••• 8890',
  ifscCode: 'HDFC0000123',
  accountType: 'Current',
  documents: {
    cancelledCheque: {
      id: 'doc-bank-01',
      name: 'Cancelled_Cheque_HDFC.pdf',
      type: 'application/pdf',
      sizeBytes: 980000,
      status: 'completed',
      progressPercent: 100,
      uploadedAt: new Date().toISOString(),
    },
  },
};

export function BankStep({ initialData, onNext, onBack, onSaveDraft }: BankStepProps) {
  const [formData, setFormData] = useState<SellerBankForm>(initialData || DEFAULT_BANK);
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
    if (!formData.documents.cancelledCheque) {
      errs.cancelledCheque = 'Cancelled cheque or bank proof upload is required';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSimulateUpload = (file: File) => {
    const mockDoc: DocumentUpload = {
      id: `doc-${Date.now()}`,
      name: file.name,
      type: file.type,
      sizeBytes: file.size,
      status: 'completed',
      progressPercent: 100,
      uploadedAt: new Date().toISOString(),
    };

    setFormData((prev) => ({
      ...prev,
      documents: { cancelledCheque: mockDoc },
    }));
    setErrors((prev) => ({ ...prev, cancelledCheque: '' }));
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
        <div className="flex items-center gap-2 text-xs font-bold text-[#053A35] mb-1">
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
        <span className="text-base shrink-0">🔒</span>
        <p>
          Your bank details are used only for eligible seller settlements and will be reviewed
          securely by Buy &amp; Build compliance.
        </p>
      </div>

      <div className="p-5 bg-white rounded-xl border border-slate-200 space-y-4">
        {/* Account Holder Name */}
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

        {/* Bank Name & IFSC Code */}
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

        {/* Account Number & Confirm Account Number */}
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

        {/* Cancelled Cheque Upload */}
        <div className="pt-2 border-t border-slate-100 space-y-2">
          <label className="block text-xs font-bold text-slate-800">
            Cancelled Cheque or Bank Passbook Proof *
          </label>
          {formData.documents.cancelledCheque ? (
            <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-lg">📄</span>
                <div>
                  <p className="text-xs font-bold text-slate-900">
                    {formData.documents.cancelledCheque.name}
                  </p>
                  <span className="text-[10px] text-emerald-700 font-semibold">
                    ✓ Upload Complete
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setFormData((prev) => ({
                    ...prev,
                    documents: {},
                  }))
                }
                className="text-xs font-bold text-rose-600 hover:text-rose-800"
              >
                Remove
              </button>
            </div>
          ) : (
            <div className="p-6 border-2 border-dashed border-slate-300 rounded-xl text-center hover:border-amber-400 bg-slate-50/50">
              <p className="text-xs font-semibold text-slate-600 mb-2">
                Upload cancelled cheque copy
              </p>
              <input
                type="file"
                id="upload-cheque"
                accept=".pdf,.jpg,.jpeg,.png"
                onChange={(e) => {
                  if (e.target.files?.[0]) handleSimulateUpload(e.target.files[0]);
                }}
                className="hidden"
              />
              <label
                htmlFor="upload-cheque"
                className="inline-block bg-slate-900 text-white text-xs font-bold px-4 py-2 rounded-lg cursor-pointer hover:bg-slate-800"
              >
                Browse File
              </label>
            </div>
          )}
          {errors.cancelledCheque && (
            <p className="text-xs text-rose-600 font-semibold">{errors.cancelledCheque}</p>
          )}
        </div>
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
            className="text-xs font-black bg-amber-500 hover:bg-amber-600 text-slate-950 px-6 border-none"
          >
            Continue to Review →
          </Button>
        </div>
      </div>
    </form>
  );
}
