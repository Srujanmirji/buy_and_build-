import { useState } from 'react';
import { Input } from '@buybuild/ui/Input';
import { Button } from '@buybuild/ui/Button';
import type { SellerBusinessForm, DocumentUpload } from '../../types';

interface BusinessStepProps {
  initialData?: SellerBusinessForm;
  onNext: (data: SellerBusinessForm) => void;
  onBack: () => void;
  onSaveDraft: (data: SellerBusinessForm) => void;
}

const DEFAULT_BUSINESS: SellerBusinessForm = {
  businessName: 'Sterling Building Materials LLP',
  businessType: 'Limited Liability Partnership',
  businessEmail: 'contact@sterlingmaterials.in',
  businessMobile: '+91 98860 11223',
  registeredAddress: 'Plot 12A, Industrial Growth Centre, Tarihal, Hubballi 580026',
  warehouseAddress: 'Warehouse B, Hubballi Goods Shed Road, Dharwad 580001',
  gstStatus: 'registered',
  gstin: '29AAAAA0000A1Z5',
  businessPan: 'AAAAA9999B',
  registrationNumber: 'LLP-IN-987654',
  yearsInBusiness: '12',
  materialCategories: ['Cement & Concrete', 'TMT Steel & Rebars', 'Hardware & Tools'],
  brandsSupplied: ['UltraTech', 'Tata Tiscon', 'Jindal Panther'],
  deliveryAreas: ['Hubballi', 'Dharwad', 'Belagavi'],
  deliveryRadiusKm: '50',
  dispatchTimeDays: '1-2 Days',
  minOrderValueRupees: '15000',
  documents: {
    gstCertificate: {
      id: 'doc-gst-01',
      name: 'GSTIN_Registration_Certificate.pdf',
      type: 'application/pdf',
      sizeBytes: 1850000,
      status: 'completed',
      progressPercent: 100,
      uploadedAt: new Date().toISOString(),
    },
  },
};

export function BusinessStep({ initialData, onNext, onBack, onSaveDraft }: BusinessStepProps) {
  const [formData, setFormData] = useState<SellerBusinessForm>(initialData || DEFAULT_BUSINESS);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (!formData.businessName.trim()) errs.businessName = 'Business name is required';
    if (!formData.registeredAddress.trim()) {
      errs.registeredAddress = 'Registered business address is required';
    }
    if (formData.gstStatus === 'registered' && (!formData.gstin || formData.gstin.length < 15)) {
      errs.gstin = 'Valid 15-digit GSTIN is required for registered businesses';
    }
    if (!formData.documents.gstCertificate) {
      errs.gstCertificate = 'GST certificate upload is required for materials verification';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSimulateUpload = (
    fieldKey: 'gstCertificate' | 'businessRegistrationProof',
    file: File,
  ) => {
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
  };

  const handleRemoveDoc = (fieldKey: 'gstCertificate' | 'businessRegistrationProof') => {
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
    <form onSubmit={handleSubmit} className="space-y-6" data-testid="step-business">
      <div className="border-b border-slate-200 pb-4">
        <div className="flex items-center gap-2 text-xs font-bold text-[#053A35] mb-1">
          <span>Step 4 of 6</span>
          <span>•</span>
          <span>Materials Business Verification</span>
        </div>
        <h2 className="font-heading font-black text-2xl text-slate-900">Business Verification</h2>
        <p className="text-xs text-slate-500 font-medium mt-1">
          Please provide your business details and upload necessary documents for materials
          verification.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Business Info Form */}
        <div className="lg:col-span-2 space-y-6">
          <div className="p-5 bg-white rounded-xl border border-slate-200 space-y-4">
            <h3 className="font-heading font-bold text-sm text-slate-900 border-b border-slate-100 pb-2">
              Business Information
            </h3>

            {/* Business Name */}
            <div>
              <label htmlFor="businessName" className="block text-xs font-bold text-slate-800 mb-1">
                Business Name *
              </label>
              <Input
                id="businessName"
                value={formData.businessName}
                onChange={(e) => setFormData({ ...formData, businessName: e.target.value })}
                placeholder="Enter full registered business name"
              />
              {errors.businessName && (
                <p className="text-xs text-rose-600 font-semibold mt-1">{errors.businessName}</p>
              )}
            </div>

            {/* Business Type & GSTIN */}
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
                  value={formData.businessType}
                  onChange={(e) => setFormData({ ...formData, businessType: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  <option value="Sole Proprietorship">Sole Proprietorship</option>
                  <option value="Partnership Firm">Partnership Firm</option>
                  <option value="Limited Liability Partnership">
                    Limited Liability Partnership (LLP)
                  </option>
                  <option value="Private Limited Company">Private Limited Company</option>
                </select>
              </div>

              <div>
                <label htmlFor="gstin" className="block text-xs font-bold text-slate-800 mb-1">
                  GSTIN * <span className="text-slate-400 font-normal">(15-Digit Format)</span>
                </label>
                <Input
                  id="gstin"
                  value={formData.gstin || ''}
                  onChange={(e) => setFormData({ ...formData, gstin: e.target.value })}
                  placeholder="29AAAAA0000A1Z5"
                />
                {errors.gstin && (
                  <p className="text-xs text-rose-600 font-semibold mt-1">{errors.gstin}</p>
                )}
              </div>
            </div>

            {/* Business Email & Mobile */}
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

          {/* Location Details Card */}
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
                rows={2}
                value={formData.registeredAddress}
                onChange={(e) => setFormData({ ...formData, registeredAddress: e.target.value })}
                placeholder="Enter complete registered business address"
                className="w-full p-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
              {errors.registeredAddress && (
                <p className="text-xs text-rose-600 font-semibold mt-1">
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

        {/* Right Column: Document Upload Box */}
        <div className="space-y-4">
          <div className="p-5 bg-white rounded-xl border border-slate-200 space-y-4">
            <h3 className="font-heading font-bold text-sm text-slate-900 border-b border-slate-100 pb-2">
              Document Upload
            </h3>
            <p className="text-[11px] text-slate-500 font-medium">
              Supported formats: PDF, JPG, PNG (Max 5MB each)
            </p>

            {/* GST Certificate Upload */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-800">GST Certificate *</label>
              {formData.documents.gstCertificate ? (
                <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">📄</span>
                    <div>
                      <p className="text-xs font-bold text-slate-900">
                        {formData.documents.gstCertificate.name}
                      </p>
                      <span className="text-[10px] text-emerald-700 font-semibold">✓ Verified</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveDoc('gstCertificate')}
                    className="text-xs font-bold text-rose-600 hover:text-rose-800"
                  >
                    🗑️
                  </button>
                </div>
              ) : (
                <div className="p-6 border-2 border-dashed border-slate-300 rounded-xl text-center hover:border-amber-400 bg-slate-50/50">
                  <p className="text-xs font-semibold text-slate-600 mb-2">
                    Drag &amp; drop or click to upload
                  </p>
                  <input
                    type="file"
                    id="upload-gst"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={(e) => {
                      if (e.target.files?.[0])
                        handleSimulateUpload('gstCertificate', e.target.files[0]);
                    }}
                    className="hidden"
                  />
                  <label
                    htmlFor="upload-gst"
                    className="inline-block bg-slate-900 text-white text-xs font-bold px-4 py-2 rounded-lg cursor-pointer hover:bg-slate-800"
                  >
                    Upload GST Proof
                  </label>
                </div>
              )}
              {errors.gstCertificate && (
                <p className="text-xs text-rose-600 font-semibold">{errors.gstCertificate}</p>
              )}
            </div>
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
            className="text-xs font-black bg-amber-500 hover:bg-amber-600 text-slate-950 px-6 border-none"
          >
            Save &amp; Continue →
          </Button>
        </div>
      </div>
    </form>
  );
}
