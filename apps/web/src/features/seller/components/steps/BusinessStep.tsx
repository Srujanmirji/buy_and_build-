import { useState } from 'react';
import { Input } from '@buybuild/ui/Input';
import { Button } from '@buybuild/ui/Button';
import type { SellerBusinessForm } from '../../types';
import { DocumentUpload } from '../../../../shared/components/DocumentUpload';
import { SELLER_DOCUMENTS, WIZARD_DOCUMENT_KINDS } from '../../seller.api';

interface BusinessStepProps {
  initialData?: SellerBusinessForm;
  onNext: (data: SellerBusinessForm) => void;
  onBack: () => void;
  onSaveDraft: (data: SellerBusinessForm) => void;
}

/**
 * A step opened without saved data starts empty, never pre-filled with the
 * mock business this used to carry.
 */
const EMPTY_BUSINESS: SellerBusinessForm = {
  businessName: '',
  businessType: '',
  businessEmail: '',
  businessMobile: '',
  registeredAddress: '',
  warehouseAddress: '',
  gstStatus: 'unregistered',
  yearsInBusiness: '',
  materialCategories: [],
  brandsSupplied: [],
  deliveryAreas: [],
  deliveryRadiusKm: '',
  dispatchTimeDays: '',
  minOrderValueRupees: '',
  documents: {},
};

export function BusinessStep({ initialData, onNext, onBack, onSaveDraft }: BusinessStepProps) {
  const [formData, setFormData] = useState<SellerBusinessForm>(initialData ?? EMPTY_BUSINESS);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (!formData.businessName.trim()) errs.businessName = 'Business name is required';
    if (!formData.businessType) errs.businessType = 'Choose your business type';
    if (!formData.registeredAddress.trim()) {
      errs.registeredAddress = 'Registered business address is required';
    }
    const gstin = formData.gstin?.trim() ?? '';
    if (gstin !== '' && gstin.length !== 15) {
      errs.gstin = 'A GSTIN is 15 characters. Check it, or leave it blank.';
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
    <form onSubmit={handleSubmit} className="space-y-6" data-testid="step-business">
      <div className="border-b border-slate-200 pb-4">
        <div className="flex items-center gap-2 text-xs font-bold text-brand-ink mb-1">
          <span>Materials Business Verification</span>
        </div>
        <h2 className="font-heading font-black text-2xl text-slate-900">Business Verification</h2>
        <p className="text-xs text-slate-600 font-medium mt-1">
          Please provide your business details and upload necessary documents for materials
          verification.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="p-5 bg-white rounded-xl border border-slate-200 space-y-4">
            <h3 className="font-heading font-bold text-sm text-slate-900 border-b border-slate-100 pb-2">
              Business Information
            </h3>

            <div>
              <label htmlFor="businessName" className="block text-xs font-bold text-slate-800 mb-1">
                Business Name *
              </label>
              <Input
                id="businessName"
                aria-invalid={errors.businessName ? true : undefined}
                aria-describedby={errors.businessName ? 'businessName-error' : undefined}
                value={formData.businessName}
                onChange={(e) => setFormData({ ...formData, businessName: e.target.value })}
                placeholder="Enter full registered business name"
              />
              {errors.businessName && (
                <p id="businessName-error" role="alert" className="text-xs text-rose-600 font-semibold mt-1">{errors.businessName}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="businessType"
                  className="block text-xs font-bold text-slate-800 mb-1"
                >
                  Business Type *
                </label>
                <select
                  id="businessType"
                  aria-invalid={errors.businessType ? true : undefined}
                  aria-describedby={errors.businessType ? 'businessType-error' : undefined}
                  value={formData.businessType}
                  onChange={(e) => setFormData({ ...formData, businessType: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  <option value="">Choose one</option>
                  <option value="Sole Proprietorship">Sole Proprietorship</option>
                  <option value="Partnership Firm">Partnership Firm</option>
                  <option value="Limited Liability Partnership">
                    Limited Liability Partnership (LLP)
                  </option>
                  <option value="Private Limited Company">Private Limited Company</option>
                </select>
                {errors.businessType && (
                  <p id="businessType-error" role="alert" className="text-xs text-rose-600 font-semibold mt-1">{errors.businessType}</p>
                )}
              </div>

              <div>
                <label htmlFor="gstin" className="block text-xs font-bold text-slate-800 mb-1">
                  GSTIN <span className="text-slate-600 font-normal">(optional, 15 characters)</span>
                </label>
                <Input
                  id="gstin"
                  aria-invalid={errors.gstin ? true : undefined}
                  aria-describedby={errors.gstin ? 'gstin-error' : undefined}
                  value={formData.gstin || ''}
                  onChange={(e) => setFormData({ ...formData, gstin: e.target.value })}
                  placeholder="29AAAAA0000A1Z5"
                />
                {errors.gstin && (
                  <p id="gstin-error" role="alert" className="text-xs text-rose-600 font-semibold mt-1">{errors.gstin}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="businessEmail"
                  className="block text-xs font-bold text-slate-800 mb-1"
                >
                  Business Email
                </label>
                <Input
                  id="businessEmail"
                  type="email"
                  value={formData.businessEmail}
                  onChange={(e) => setFormData({ ...formData, businessEmail: e.target.value })}
                  placeholder="contact@sterlingmaterials.in"
                />
              </div>

              <div>
                <label
                  htmlFor="businessMobile"
                  className="block text-xs font-bold text-slate-800 mb-1"
                >
                  Business Phone Number
                </label>
                <Input
                  id="businessMobile"
                  value={formData.businessMobile}
                  onChange={(e) => setFormData({ ...formData, businessMobile: e.target.value })}
                  placeholder="+91 98860 11223"
                />
              </div>
            </div>
          </div>

          <div className="p-5 bg-white rounded-xl border border-slate-200 space-y-4">
            <h3 className="font-heading font-bold text-sm text-slate-900 border-b border-slate-100 pb-2">
              Location Details
            </h3>

            <div>
              <label
                htmlFor="registeredAddress"
                className="block text-xs font-bold text-slate-800 mb-1"
              >
                Registered Address *
              </label>
              <textarea
                id="registeredAddress"
                aria-invalid={errors.registeredAddress ? true : undefined}
                aria-describedby={errors.registeredAddress ? 'registeredAddress-error' : undefined}
                rows={2}
                value={formData.registeredAddress}
                onChange={(e) => setFormData({ ...formData, registeredAddress: e.target.value })}
                placeholder="Enter complete registered business address"
                className="w-full p-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
              {errors.registeredAddress && (
                <p id="registeredAddress-error" role="alert" className="text-xs text-rose-600 font-semibold mt-1">
                  {errors.registeredAddress}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="warehouseAddress"
                className="block text-xs font-bold text-slate-800 mb-1"
              >
                Warehouse / Delivery Depot Address (Optional)
              </label>
              <Input
                id="warehouseAddress"
                value={formData.warehouseAddress}
                onChange={(e) => setFormData({ ...formData, warehouseAddress: e.target.value })}
                placeholder="Search warehouse city or pin code"
              />
            </div>
          </div>
        </div>

        <DocumentUpload
          api={SELLER_DOCUMENTS}
          askedElsewhere={WIZARD_DOCUMENT_KINDS}
          kinds={[
            { kind: 'gst_certificate', label: 'GST registration certificate' },
            { kind: 'business_proof', label: 'Business registration proof' },
          ]}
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
          Back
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
            Save &amp; Continue →
          </Button>
        </div>
      </div>
    </form>
  );
}
