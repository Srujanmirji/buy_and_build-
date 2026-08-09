import React, { useState } from 'react';
import { Badge } from '@buybuild/ui/Badge';
import { Button } from '@buybuild/ui/Button';
import type { AgentPublicProfileData } from '../../types';
import { ProfilePreview } from '../common/ProfilePreview';

interface PublicProfileStepProps {
  initialData: AgentPublicProfileData;
  onNext: (data: AgentPublicProfileData) => void;
  onBack: () => void;
  onSaveDraft: () => void;
}

export const PublicProfileStep: React.FC<PublicProfileStepProps> = ({
  initialData,
  onNext,
  onBack,
  onSaveDraft,
}) => {
  const [formData, setFormData] = useState<AgentPublicProfileData>(initialData);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.displayName.trim()) {
      setError('Please enter a public display name');
      return;
    }
    if (!formData.headline.trim()) {
      setError('Please enter a professional headline');
      return;
    }
    if (!formData.aboutBio.trim()) {
      setError('Please provide a short about bio for buyers');
      return;
    }

    setError(null);
    onNext(formData);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-8" data-testid="step-public-profile">
      <div className="border-b border-slate-200 pb-4">
        <Badge variant="primary" className="bg-amber-500 text-slate-950 font-black mb-2">
          STEP 7 OF 9
        </Badge>
        <h2 className="font-heading font-black text-2xl text-slate-900">
          Public Agent Profile Setup &amp; Preview
        </h2>
        <p className="text-xs text-slate-600 font-medium mt-1">
          Customize how your agent profile will look to buyers and property seekers on Buy N Build.
        </p>
      </div>

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold rounded-xl">
          ⚠️ {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Side Inputs */}
        <div className="lg:col-span-6 space-y-5">
          <div className="space-y-1.5">
            <label htmlFor="pub-photo" className="block text-xs font-bold text-slate-800">
              Profile Photo URL
            </label>
            <input
              id="pub-photo"
              type="url"
              value={formData.photoUrl || ''}
              onChange={(e) => setFormData({ ...formData, photoUrl: e.target.value })}
              placeholder="https://images.unsplash.com/..."
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white font-medium"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="pub-name" className="block text-xs font-bold text-slate-800">
              Display Name <span className="text-red-500">*</span>
            </label>
            <input
              id="pub-name"
              type="text"
              required
              value={formData.displayName}
              onChange={(e) => setFormData({ ...formData, displayName: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white font-medium"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="pub-headline" className="block text-xs font-bold text-slate-800">
              Professional Headline <span className="text-red-500">*</span>
            </label>
            <input
              id="pub-headline"
              type="text"
              required
              value={formData.headline}
              onChange={(e) => setFormData({ ...formData, headline: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white font-medium"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="pub-bio" className="block text-xs font-bold text-slate-800">
              About Bio for Buyers <span className="text-red-500">*</span>
            </label>
            <textarea
              id="pub-bio"
              required
              rows={4}
              value={formData.aboutBio}
              onChange={(e) => setFormData({ ...formData, aboutBio: e.target.value })}
              placeholder="Highlight your track record, property advisory experience, and client satisfaction..."
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white font-medium"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="pub-hours" className="block text-xs font-bold text-slate-800">
              Business Hours Display
            </label>
            <input
              id="pub-hours"
              type="text"
              value={formData.businessHours}
              onChange={(e) => setFormData({ ...formData, businessHours: e.target.value })}
              placeholder="Mon - Sat: 09:00 AM - 07:00 PM"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white font-medium"
            />
          </div>

          <label className="flex items-center gap-3 cursor-pointer pt-2">
            <input
              type="checkbox"
              checked={formData.showPublicReraBadge}
              onChange={(e) =>
                setFormData({ ...formData, showPublicReraBadge: e.target.checked })
              }
              className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
            />
            <span className="text-xs font-bold text-slate-800">
              Show Verified RERA Badge on Profile (When RERA is approved)
            </span>
          </label>
        </div>

        {/* Right Side Live Profile Preview */}
        <div className="lg:col-span-6 bg-slate-50 p-6 rounded-2xl border border-slate-200">
          <ProfilePreview profile={formData} />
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
            className="text-xs font-black bg-amber-500 hover:bg-amber-600 text-slate-950 px-8 py-2.5 rounded-xl border-none shadow-md cursor-pointer"
          >
            Continue to Contact Preferences →
          </Button>
        </div>
      </div>
    </form>
  );
};
