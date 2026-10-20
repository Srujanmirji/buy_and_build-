import { useState } from 'react';
import { Card } from '@buybuild/ui/Card';
import { Badge } from '@buybuild/ui/Badge';
import { Button } from '@buybuild/ui/Button';
import type {
  SellerSellingTypeForm,
  SellingType,
  PropertySubRole,
  ServiceSubRole,
  MaterialSubRole,
} from '../../types';
import { MarketplaceIcon } from '../../../../shared/components/MarketplaceIcon';

interface SellingTypeStepProps {
  initialData: SellerSellingTypeForm;
  onNext: (data: SellerSellingTypeForm) => void;
  onBack: () => void;
  onSaveDraft: (data: SellerSellingTypeForm) => void;
}

export function SellingTypeStep({
  initialData,
  onNext,
  onBack,
  onSaveDraft,
}: SellingTypeStepProps) {
  const [formData, setFormData] = useState<SellerSellingTypeForm>(initialData);
  const [error, setError] = useState<string>('');

  const toggleType = (type: SellingType) => {
    setFormData((prev) => {
      const selected = prev.selectedTypes.includes(type)
        ? prev.selectedTypes.filter((t) => t !== type)
        : [...prev.selectedTypes, type];
      return { ...prev, selectedTypes: selected };
    });
    setError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (formData.selectedTypes.length === 0) {
      setError('Please select at least one selling option to continue');
      return;
    }
    onNext(formData);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6" data-testid="step-selling-type">
      <div className="border-b border-slate-200 pb-4">
        <h2 className="font-heading font-black text-2xl text-slate-900">Choose What to Sell</h2>
        <p className="text-xs text-slate-500 font-medium mt-1">
          Select the categories that best describe your offerings. You can select multiple options.
        </p>
      </div>

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold rounded-xl">
          <MarketplaceIcon name="alert" className="inline h-3.5 w-3.5 align-text-bottom" /> {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card
          interactive
          onClick={() => toggleType('materials')}
          className={`p-5 cursor-pointer border-2 transition-all flex flex-col justify-between ${
            formData.selectedTypes.includes('materials')
              ? 'border-amber-500 bg-amber-50/40 shadow-sm'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <MarketplaceIcon name="box" className="h-7 w-7 text-amber-600" />
              <input
                type="checkbox"
                checked={formData.selectedTypes.includes('materials')}
                onChange={() => {}}
                className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
                aria-label="Select Construction Materials"
              />
            </div>
            <div>
              <h3 className="font-heading font-bold text-base text-slate-900">
                Construction Materials
              </h3>
              <p className="text-xs text-slate-500 mt-1 font-medium leading-relaxed">
                Raw materials, prefabricated components, steel, cement, and finishing supplies.
              </p>
            </div>
          </div>
          <div className="pt-3 border-t border-slate-100 mt-4">
            <Badge
              variant="secondary"
              className="bg-amber-100 text-amber-900 text-[10px] font-bold"
            >
              Requires Business Verification
            </Badge>
          </div>
        </Card>

        <Card
          interactive
          onClick={() => toggleType('properties')}
          className={`p-5 cursor-pointer border-2 transition-all flex flex-col justify-between ${
            formData.selectedTypes.includes('properties')
              ? 'border-amber-500 bg-amber-50/40 shadow-sm'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <MarketplaceIcon name="building" className="h-7 w-7 text-amber-600" />
              <input
                type="checkbox"
                checked={formData.selectedTypes.includes('properties')}
                onChange={() => {}}
                className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
                aria-label="Select Properties"
              />
            </div>
            <div>
              <h3 className="font-heading font-bold text-base text-slate-900">Properties</h3>
              <p className="text-xs text-slate-500 mt-1 font-medium leading-relaxed">
                Residential plots, apartments, villas, commercial spaces, and industrial land.
              </p>
            </div>
          </div>
          <div className="pt-3 border-t border-slate-100 mt-4">
            <Badge variant="neutral" className="bg-slate-100 text-slate-800 text-[10px] font-bold">
              Standard ID Verification
            </Badge>
          </div>
        </Card>

        <Card
          interactive
          onClick={() => toggleType('services')}
          className={`p-5 cursor-pointer border-2 transition-all flex flex-col justify-between ${
            formData.selectedTypes.includes('services')
              ? 'border-amber-500 bg-amber-50/40 shadow-sm'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <MarketplaceIcon name="tool" className="h-7 w-7 text-amber-600" />
              <input
                type="checkbox"
                checked={formData.selectedTypes.includes('services')}
                onChange={() => {}}
                className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
                aria-label="Select Professional Services"
              />
            </div>
            <div>
              <h3 className="font-heading font-bold text-base text-slate-900">
                Professional Services
              </h3>
              <p className="text-xs text-slate-500 mt-1 font-medium leading-relaxed">
                Architectural design, turnkey contracting, plumbing, electrical, and labor.
              </p>
            </div>
          </div>
          <div className="pt-3 border-t border-slate-100 mt-4">
            <Badge variant="neutral" className="bg-slate-100 text-slate-800 text-[10px] font-bold">
              License Verification Required
            </Badge>
          </div>
        </Card>
      </div>

      <div className="space-y-6 pt-4 border-t border-slate-200">
        {formData.selectedTypes.includes('properties') && (
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-800">
              Property Lister Profile Type
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {(['Owner', 'Agent', 'Developer', 'Builder'] as PropertySubRole[]).map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => setFormData({ ...formData, propertySubRole: role })}
                  className={`p-2.5 rounded-lg border text-xs font-bold transition-colors ${
                    formData.propertySubRole === role
                      ? 'bg-amber-500 text-brand-ink font-black border-amber-500 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {role}
                </button>
              ))}
            </div>

            {formData.propertySubRole === 'Agent' && (
              <div className="mt-3 p-4 bg-emerald-50 border border-emerald-300 rounded-xl flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
                <div className="space-y-0.5">
                  <span className="font-bold text-slate-900 block">
                    <MarketplaceIcon
                      name="building"
                      className="mr-1 inline h-4 w-4 align-text-bottom"
                    />
                    Real Estate Agent / Broker Verification Track
                  </span>
                  <p className="text-slate-600 font-medium">
                    Real Estate Agents receive dedicated identity verification, agent badges, and a
                    custom public profile.
                  </p>
                </div>
                <a
                  href="/agent"
                  className="bg-emerald-700 hover:bg-emerald-800 text-white font-black text-xs px-4 py-2 rounded-lg shrink-0 shadow-sm transition-colors text-center"
                >
                  Launch Agent Onboarding →
                </a>
              </div>
            )}
          </div>
        )}

        {formData.selectedTypes.includes('services') && (
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-800">
              Service Business Structure
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(
                [
                  'Individual Professional',
                  'Service Company',
                  'Contractor / Agency',
                ] as ServiceSubRole[]
              ).map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => setFormData({ ...formData, serviceSubRole: role })}
                  className={`p-2.5 rounded-lg border text-xs font-bold transition-colors ${
                    formData.serviceSubRole === role
                      ? 'bg-amber-500 text-brand-ink font-black border-amber-500 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {role}
                </button>
              ))}
            </div>
          </div>
        )}

        {formData.selectedTypes.includes('materials') && (
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-800">Material Supply Type</label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {(
                [
                  'Retailer',
                  'Wholesaler',
                  'Manufacturer',
                  'Distributor',
                  'Dealer',
                ] as MaterialSubRole[]
              ).map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => setFormData({ ...formData, materialSubRole: role })}
                  className={`p-2.5 rounded-lg border text-xs font-bold transition-colors ${
                    formData.materialSubRole === role
                      ? 'bg-amber-500 text-brand-ink font-black border-amber-500 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {role}
                </button>
              ))}
            </div>
          </div>
        )}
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
            Continue →
          </Button>
        </div>
      </div>
    </form>
  );
}
