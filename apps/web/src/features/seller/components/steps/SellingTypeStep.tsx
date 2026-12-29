import { useState } from 'react';
import { Card } from '@buybuild/ui/Card';
import { Badge } from '@buybuild/ui/Badge';
import { Button } from '@buybuild/ui/Button';
import type { SellerSellingTypeForm, SellingType, MaterialSubRole } from '../../types';
import { MarketplaceIcon } from '../../../../shared/components/MarketplaceIcon';
import { ServicesLinkCard } from '../ServicesLinkCard';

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
        <p className="text-xs text-slate-600 font-medium mt-1">
          Tell us what you supply. Service businesses list from Services instead.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold rounded-xl"
        >
          <MarketplaceIcon name="alert" className="inline h-3.5 w-3.5 align-text-bottom" /> {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card
          interactive
          onClick={() => toggleType('materials')}
          className={`p-5 cursor-pointer border-2 transition flex flex-col justify-between ${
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
              <p className="text-xs text-slate-600 mt-1 font-medium leading-relaxed">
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

        <ServicesLinkCard />
      </div>

      <div className="space-y-6 pt-4 border-t border-slate-200">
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
                  className={`min-h-11 p-2.5 rounded-lg border text-xs font-bold transition-colors ${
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
