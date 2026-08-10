import { useState } from 'react';
import { Input } from '@buybuild/ui/Input';
import { Button } from '@buybuild/ui/Button';
import type { SellerIdentityForm, DocumentUpload } from '../../types';

interface IdentityStepProps {
  initialData: SellerIdentityForm;
  onNext: (data: SellerIdentityForm) => void;
  onBack: () => void;
  onSaveDraft: (data: SellerIdentityForm) => void;
}

export function IdentityStep({ initialData, onNext, onBack, onSaveDraft }: IdentityStepProps) {
  const [formData, setFormData] = useState<SellerIdentityForm>(initialData);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (!formData.fullName.trim()) errs.fullName = 'Legal name is required';
    if (!formData.dob) errs.dob = 'Date of birth is required';
    if (!formData.aadhaarNumber || formData.aadhaarNumber.length < 12) {
      errs.aadhaarNumber = 'Valid 12-digit Aadhaar number is required';
    }
    if (!formData.panNumber || formData.panNumber.length < 10) {
      errs.panNumber = 'Valid 10-character PAN number is required';
    }
    if (!formData.residentialAddress.trim()) {
      errs.residentialAddress = 'Residential address is required';
    }
    if (!formData.documents.aadhaarProof) {
      errs.aadhaarProof = 'Aadhaar document upload is required';
    }
    if (!formData.documents.panProof) {
      errs.panProof = 'PAN document upload is required';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSimulateUpload = (
    fieldKey: 'aadhaarProof' | 'panProof' | 'addressProof',
    file: File,
  ) => {
    if (!['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'].includes(file.type)) {
      setErrors((prev) => ({
        ...prev,
        [fieldKey]: 'Unsupported format. Please upload PDF, JPG, or PNG',
      }));
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setErrors((prev) => ({
        ...prev,
        [fieldKey]: 'File size exceeds 5MB limit',
      }));
      return;
    }

    setTimeout(() => {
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
        documents: { ...prev.documents, [fieldKey]: mockDoc },
      }));
      setErrors((prev) => ({ ...prev, [fieldKey]: '' }));
    }, 600);
  };

  const handleRemoveDoc = (fieldKey: 'aadhaarProof' | 'panProof' | 'addressProof') => {
    setFormData((prev) => {
      const updatedDocs = { ...prev.documents };
      delete updatedDocs[fieldKey];
      return { ...prev, documents: updatedDocs };
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (validate()) {
      onNext(formData);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6" data-testid="step-identity">
      <div className="border-b border-slate-200 pb-4">
        <h2 className="font-heading font-black text-2xl text-slate-900">
          Personal Identity Verification
        </h2>
        <p className="text-xs text-slate-500 font-medium mt-1">
          Complete your KYC to unlock property and service listing capabilities.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Personal Form */}
        <div className="lg:col-span-2 space-y-4">
          <div className="p-4 bg-white rounded-xl border border-slate-200 space-y-4">
            <h3 className="font-heading font-bold text-sm text-slate-900 border-b border-slate-100 pb-2">
              Personal Details
            </h3>

            {/* Date of Birth */}
            <div>
              <label htmlFor="dob" className="block text-xs font-bold text-slate-800 mb-1">
                Date of Birth *
              </label>
              <Input
                id="dob"
                type="date"
                value={formData.dob}
                onChange={(e) => setFormData({ ...formData, dob: e.target.value })}
              />
              {errors.dob && (
                <p className="text-xs text-rose-600 font-semibold mt-1">{errors.dob}</p>
              )}
            </div>

            {/* Aadhaar Number */}
            <div>
              <label
                htmlFor="aadhaarNumber"
                className="block text-xs font-bold text-slate-800 mb-1"
              >
                Aadhaar Number *{' '}
                <span className="text-slate-400 font-normal">(Masked for security)</span>
              </label>
              <Input
                id="aadhaarNumber"
                value={formData.aadhaarNumber}
                onChange={(e) => setFormData({ ...formData, aadhaarNumber: e.target.value })}
                placeholder="XXXX-XXXX-4921"
              />
              {errors.aadhaarNumber && (
                <p className="text-xs text-rose-600 font-semibold mt-1">{errors.aadhaarNumber}</p>
              )}
            </div>

            {/* PAN Number */}
            <div>
              <label htmlFor="panNumber" className="block text-xs font-bold text-slate-800 mb-1">
                PAN Number *{' '}
                <span className="text-slate-400 font-normal">(Masked for security)</span>
              </label>
              <Input
                id="panNumber"
                value={formData.panNumber}
                onChange={(e) => setFormData({ ...formData, panNumber: e.target.value })}
                placeholder="XXXXX1234X"
              />
              {errors.panNumber && (
                <p className="text-xs text-rose-600 font-semibold mt-1">{errors.panNumber}</p>
              )}
            </div>

            {/* Registered Address */}
            <div>
              <label
                htmlFor="residentialAddress"
                className="block text-xs font-bold text-slate-800 mb-1"
              >
                Registered Residential Address *
              </label>
              <textarea
                id="residentialAddress"
                rows={3}
                value={formData.residentialAddress}
                onChange={(e) => setFormData({ ...formData, residentialAddress: e.target.value })}
                placeholder="Enter full residential address as per official documents"
                className="w-full p-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
              {errors.residentialAddress && (
                <p className="text-xs text-rose-600 font-semibold mt-1">
                  {errors.residentialAddress}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Security Banner */}
        <div className="space-y-4">
          <div className="p-5 bg-emerald-50 rounded-2xl border border-emerald-200 text-emerald-950 space-y-3">
            <div className="flex items-center gap-2 font-heading font-black text-sm text-[#053A35]">
              <span>🛡️</span>
              <span>Bank-Grade Security</span>
            </div>
            <p className="text-xs text-emerald-900 leading-relaxed font-medium">
              Your personal identity data is encrypted and handled according to strict industrial
              compliance standards.
            </p>
            <ul className="space-y-1.5 text-xs text-emerald-800 font-semibold">
              <li className="flex items-center gap-1.5">✓ End-to-end 256-bit encryption</li>
              <li className="flex items-center gap-1.5">✓ ISO 27001 Certified Storage</li>
              <li className="flex items-center gap-1.5">✓ Never shared with 3rd parties</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Supporting Document Uploads Section */}
      <div className="p-5 bg-white rounded-xl border border-slate-200 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <h3 className="font-heading font-bold text-sm text-slate-900">
            Supporting Identity Documents
          </h3>
          <span className="text-xs text-slate-500 font-medium">
            Formats: PDF, JPG, PNG (Max 5MB each)
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Aadhaar Upload Box */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-800">Aadhaar Card Copy *</label>
            {formData.documents.aadhaarProof ? (
              <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-lg">📄</span>
                  <div>
                    <p className="text-xs font-bold text-slate-900">
                      {formData.documents.aadhaarProof.name}
                    </p>
                    <span className="text-[10px] text-emerald-700 font-semibold">
                      ✓ Upload Complete
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveDoc('aadhaarProof')}
                  className="text-xs font-bold text-rose-600 hover:text-rose-800 p-1"
                >
                  Remove
                </button>
              </div>
            ) : (
              <div className="p-6 border-2 border-dashed border-slate-300 rounded-xl text-center hover:border-amber-400 bg-slate-50/50 transition-colors">
                <p className="text-xs font-semibold text-slate-600 mb-2">
                  Drag &amp; drop Aadhaar copy or browse
                </p>
                <input
                  type="file"
                  id="upload-aadhaar"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={(e) => {
                    if (e.target.files?.[0])
                      handleSimulateUpload('aadhaarProof', e.target.files[0]);
                  }}
                  className="hidden"
                />
                <label
                  htmlFor="upload-aadhaar"
                  className="inline-block bg-slate-900 text-white text-xs font-bold px-4 py-2 rounded-lg cursor-pointer hover:bg-slate-800"
                >
                  Browse Files
                </label>
              </div>
            )}
            {errors.aadhaarProof && (
              <p className="text-xs text-rose-600 font-semibold">{errors.aadhaarProof}</p>
            )}
          </div>

          {/* PAN Upload Box */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-800">PAN Card Copy *</label>
            {formData.documents.panProof ? (
              <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-lg">📄</span>
                  <div>
                    <p className="text-xs font-bold text-slate-900">
                      {formData.documents.panProof.name}
                    </p>
                    <span className="text-[10px] text-emerald-700 font-semibold">
                      ✓ Upload Complete
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveDoc('panProof')}
                  className="text-xs font-bold text-rose-600 hover:text-rose-800 p-1"
                >
                  Remove
                </button>
              </div>
            ) : (
              <div className="p-6 border-2 border-dashed border-slate-300 rounded-xl text-center hover:border-amber-400 bg-slate-50/50 transition-colors">
                <p className="text-xs font-semibold text-slate-600 mb-2">
                  Drag &amp; drop PAN copy or browse
                </p>
                <input
                  type="file"
                  id="upload-pan"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={(e) => {
                    if (e.target.files?.[0]) handleSimulateUpload('panProof', e.target.files[0]);
                  }}
                  className="hidden"
                />
                <label
                  htmlFor="upload-pan"
                  className="inline-block bg-slate-900 text-white text-xs font-bold px-4 py-2 rounded-lg cursor-pointer hover:bg-slate-800"
                >
                  Browse Files
                </label>
              </div>
            )}
            {errors.panProof && (
              <p className="text-xs text-rose-600 font-semibold">{errors.panProof}</p>
            )}
          </div>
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
            Continue →
          </Button>
        </div>
      </div>
    </form>
  );
}
