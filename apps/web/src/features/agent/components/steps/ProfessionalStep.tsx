import React, { useState } from 'react';
import { Badge } from '@buybuild/ui/Badge';
import { Button } from '@buybuild/ui/Button';
import type { AgentProfessionalData, PropertySpecialization } from '../../types';
import { PrivacyBadge } from '../common/PrivacyBadge';
import { MarketplaceIcon } from '../../../../shared/components/MarketplaceIcon';

interface ProfessionalStepProps {
  initialData: AgentProfessionalData;
  onNext: (data: AgentProfessionalData) => void;
  onBack: () => void;
  onSaveDraft: () => void;
}

const SPECIALIZATION_OPTIONS: PropertySpecialization[] = [
  'Residential Sale',
  'Residential Rent',
  'Commercial Sale',
  'Commercial Rent',
  'Land and Plots',
  'New Projects',
  'Luxury Properties',
  'Industrial Property',
  'Agricultural Land',
];

const LANGUAGE_OPTIONS = ['English', 'Hindi', 'Telugu', 'Tamil', 'Kannada', 'Marathi'];

export const ProfessionalStep: React.FC<ProfessionalStepProps> = ({
  initialData,
  onNext,
  onBack,
  onSaveDraft,
}) => {
  const [formData, setFormData] = useState<AgentProfessionalData>(initialData);
  const [newLocality, setNewLocality] = useState('');
  const [error, setError] = useState<string | null>(null);

  const toggleSpecialization = (spec: PropertySpecialization) => {
    setFormData((prev) => {
      const exists = prev.specializations.includes(spec);
      const updated = exists
        ? prev.specializations.filter((s) => s !== spec)
        : [...prev.specializations, spec];
      return { ...prev, specializations: updated };
    });
  };

  const toggleLanguage = (lang: string) => {
    setFormData((prev) => {
      const exists = prev.languagesSpoken.includes(lang);
      const updated = exists
        ? prev.languagesSpoken.filter((l) => l !== lang)
        : [...prev.languagesSpoken, lang];
      return { ...prev, languagesSpoken: updated };
    });
  };

  const handleAddLocality = () => {
    if (!newLocality.trim()) return;
    if (!formData.localitiesServed.includes(newLocality.trim())) {
      setFormData((prev) => ({
        ...prev,
        localitiesServed: [...prev.localitiesServed, newLocality.trim()],
      }));
    }
    setNewLocality('');
  };

  const handleRemoveLocality = (loc: string) => {
    setFormData((prev) => ({
      ...prev,
      localitiesServed: prev.localitiesServed.filter((l) => l !== loc),
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.publicDisplayName.trim()) {
      setError('Please provide a public display name');
      return;
    }
    if (!formData.professionalHeadline.trim()) {
      setError('Please provide a professional headline');
      return;
    }
    if (formData.specializations.length === 0) {
      setError('Please select at least one property specialization');
      return;
    }
    if (formData.localitiesServed.length === 0) {
      setError('Please add at least one operating locality served');
      return;
    }

    setError(null);
    onNext(formData);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6" data-testid="step-professional">
      <div className="border-b border-slate-200 pb-4">
        <Badge variant="primary" className="bg-amber-500 text-brand-ink font-black mb-2">
          STEP 5 OF 9
        </Badge>
        <h2 className="font-heading font-black text-2xl text-slate-900">
          Professional Details &amp; Specializations
        </h2>
        <p className="text-xs text-slate-600 font-medium mt-1">
          Configure your professional agent bio, property specializations, and operating localities.
        </p>
      </div>

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold rounded-xl">
          <MarketplaceIcon name="alert" className="inline h-3.5 w-3.5 align-text-bottom" /> {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        <div className="space-y-1.5 sm:col-span-2">
          <div className="flex items-center justify-between">
            <label htmlFor="prof-display-name" className="block text-xs font-bold text-slate-800">
              Public Display Name <span className="text-red-500">*</span>
            </label>
            <PrivacyBadge type="public" label="Publicly Visible" />
          </div>
          <input
            id="prof-display-name"
            type="text"
            required
            value={formData.publicDisplayName}
            onChange={(e) => setFormData({ ...formData, publicDisplayName: e.target.value })}
            placeholder="e.g. Rajesh Sharma"
            className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white font-medium"
          />
        </div>

        <div className="space-y-1.5 sm:col-span-2">
          <div className="flex items-center justify-between">
            <label htmlFor="prof-headline" className="block text-xs font-bold text-slate-800">
              Professional Headline <span className="text-red-500">*</span>
            </label>
            <PrivacyBadge type="public" label="Publicly Visible" />
          </div>
          <input
            id="prof-headline"
            type="text"
            required
            value={formData.professionalHeadline}
            onChange={(e) => setFormData({ ...formData, professionalHeadline: e.target.value })}
            placeholder="e.g. Senior Real Estate Consultant | Prime Hyderabad Properties"
            className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white font-medium"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="prof-exp" className="block text-xs font-bold text-slate-800">
            Years of Experience <span className="text-red-500">*</span>
          </label>
          <input
            id="prof-exp"
            type="number"
            min={0}
            max={60}
            required
            value={formData.yearsOfExperience}
            onChange={(e) =>
              setFormData({ ...formData, yearsOfExperience: parseInt(e.target.value) || 0 })
            }
            className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white font-medium"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="prof-city" className="block text-xs font-bold text-slate-800">
            Primary Operating City <span className="text-red-500">*</span>
          </label>
          <input
            id="prof-city"
            type="text"
            required
            value={formData.primaryCity}
            onChange={(e) => setFormData({ ...formData, primaryCity: e.target.value })}
            placeholder="e.g. Hyderabad"
            className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white font-medium"
          />
        </div>
      </div>

      <div className="space-y-2 pt-2">
        <div className="flex items-center justify-between">
          <label className="block text-xs font-bold text-slate-800">
            Property Specializations (Select all that apply) <span className="text-red-500">*</span>
          </label>
          <PrivacyBadge type="public" label="Public Badges" />
        </div>
        <div className="flex flex-wrap gap-2">
          {SPECIALIZATION_OPTIONS.map((spec) => {
            const isSelected = formData.specializations.includes(spec);
            return (
              <button
                key={spec}
                type="button"
                onClick={() => toggleSpecialization(spec)}
                aria-pressed={isSelected}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-amber-500 text-brand-ink shadow-sm border border-amber-600 font-black'
                    : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50'
                }`}
              >
                <MarketplaceIcon
                  name={isSelected ? 'check' : 'plus'}
                  className="mr-1 inline h-3.5 w-3.5 align-text-bottom"
                />
                {spec}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2 pt-2">
        <label htmlFor="prof-locality-input" className="block text-xs font-bold text-slate-800">
          Localities Served in {formData.primaryCity || 'City'}{' '}
          <span className="text-red-500">*</span>
        </label>
        <div className="flex gap-2">
          <input
            id="prof-locality-input"
            type="text"
            value={newLocality}
            onChange={(e) => setNewLocality(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddLocality();
              }
            }}
            placeholder="Type locality (e.g. Banjara Hills) and press Enter"
            className="flex-grow px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white font-medium"
          />
          <Button
            type="button"
            variant="outline"
            onClick={handleAddLocality}
            className="text-xs font-bold text-slate-800"
          >
            Add Locality
          </Button>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          {formData.localitiesServed.map((loc) => (
            <span
              key={loc}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-100 text-slate-800 text-xs font-bold border border-slate-300"
            >
              <MarketplaceIcon name="pin" className="inline h-3.5 w-3.5 align-text-bottom" /> {loc}
              <button
                type="button"
                onClick={() => handleRemoveLocality(loc)}
                aria-label={`Remove ${loc}`}
                className="text-slate-500 hover:text-rose-600 font-black ml-1 cursor-pointer"
              >
                <MarketplaceIcon name="close" className="h-3.5 w-3.5" />
              </button>
            </span>
          ))}
        </div>
      </div>

      <div className="space-y-2 pt-2">
        <label className="block text-xs font-bold text-slate-800">Languages Spoken</label>
        <div className="flex flex-wrap gap-2">
          {LANGUAGE_OPTIONS.map((lang) => {
            const isSelected = formData.languagesSpoken.includes(lang);
            return (
              <button
                key={lang}
                type="button"
                onClick={() => toggleLanguage(lang)}
                aria-pressed={isSelected}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50'
                }`}
              >
                {isSelected && (
                  <MarketplaceIcon
                    name="check"
                    className="mr-1 inline h-3.5 w-3.5 align-text-bottom"
                  />
                )}
                {lang}
              </button>
            );
          })}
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
            onClick={onSaveDraft}
            className="text-xs font-bold"
          >
            Save Draft
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            className="text-xs font-black bg-amber-500 hover:bg-amber-600 text-brand-ink px-8 py-2.5 rounded-xl border-none shadow-md cursor-pointer"
          >
            Continue to Agency Details →
          </Button>
        </div>
      </div>
    </form>
  );
};
