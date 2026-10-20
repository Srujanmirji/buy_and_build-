import React, { useState } from 'react';
import { Badge } from '@buybuild/ui/Badge';
import { Button } from '@buybuild/ui/Button';
import type { AgentContactPreferencesData } from '../../types';
import { MarketplaceIcon } from '../../../../shared/components/MarketplaceIcon';

interface ContactPreferencesStepProps {
  initialData: AgentContactPreferencesData;
  onNext: (data: AgentContactPreferencesData) => void;
  onBack: () => void;
  onSaveDraft: () => void;
}

export const ContactPreferencesStep: React.FC<ContactPreferencesStepProps> = ({
  initialData,
  onNext,
  onBack,
  onSaveDraft,
}) => {
  const [formData, setFormData] = useState<AgentContactPreferencesData>(initialData);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onNext(formData);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6" data-testid="step-contact-preferences">
      <div className="border-b border-slate-200 pb-4">
        <Badge variant="primary" className="bg-amber-500 text-brand-ink font-black mb-2">
          STEP 8 OF 9
        </Badge>
        <h2 className="font-heading font-black text-2xl text-slate-900">
          Contact Preferences &amp; Notification Settings
        </h2>
        <p className="text-xs text-slate-600 font-medium mt-1">
          Configure how buyers connect with you. Note: Customer phone numbers are contact-gated
          based on Buy N Build membership rules.
        </p>
      </div>

      <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl space-y-1 text-xs text-amber-950">
        <strong className="font-bold block text-slate-900">
          <MarketplaceIcon name="lock" className="inline h-3.5 w-3.5 align-text-bottom" /> Contact
          Gating Notice:
        </strong>
        <p className="leading-relaxed font-medium">
          Buy N Build properties operate strictly via direct inquiry methods (Reveal Phone, Email
          Agent, Send Enquiry). Automatic visit scheduling, token payments, or appointment booking
          are never enabled.
        </p>
      </div>

      <div className="space-y-4 bg-white p-6 rounded-2xl border border-slate-200">
        <h3 className="font-heading font-bold text-base text-slate-900">
          Allowed Customer Contact Methods
        </h3>

        <div className="space-y-3">
          <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
            <div>
              <span className="text-xs font-bold text-slate-900 block">
                <MarketplaceIcon name="phone" className="inline h-3.5 w-3.5 align-text-bottom" />{' '}
                Reveal Phone Number
              </span>
              <span className="text-[11px] text-slate-500 font-medium">
                Subscribed buyers can click "Reveal Phone" to access your verified hotline.
              </span>
            </div>
            <input
              type="checkbox"
              checked={formData.allowPhoneReveal}
              onChange={(e) => setFormData({ ...formData, allowPhoneReveal: e.target.checked })}
              className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
            />
          </label>

          <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
            <div>
              <span className="text-xs font-bold text-slate-900 block">
                <MarketplaceIcon name="mail" className="inline h-3.5 w-3.5 align-text-bottom" />{' '}
                Email Enquiries
              </span>
              <span className="text-[11px] text-slate-500 font-medium">
                Receive buyer project requirements directly in your agent email inbox.
              </span>
            </div>
            <input
              type="checkbox"
              checked={formData.allowEmailEnquiries}
              onChange={(e) => setFormData({ ...formData, allowEmailEnquiries: e.target.checked })}
              className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
            />
          </label>

          <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
            <div>
              <span className="text-xs font-bold text-slate-900 block">
                <MarketplaceIcon name="mail" className="inline h-3.5 w-3.5 align-text-bottom" />{' '}
                In-Platform Enquiries
              </span>
              <span className="text-[11px] text-slate-500 font-medium">
                Store leads in your Buy N Build Seller &amp; Agent Lead Management Console.
              </span>
            </div>
            <input
              type="checkbox"
              checked={formData.allowInPlatformEnquiries}
              onChange={(e) =>
                setFormData({ ...formData, allowInPlatformEnquiries: e.target.checked })
              }
              className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
            />
          </label>

          <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
            <div>
              <span className="text-xs font-bold text-slate-900 block">
                <MarketplaceIcon name="message" className="inline h-3.5 w-3.5 align-text-bottom" />{' '}
                WhatsApp Contact (When Supported)
              </span>
              <span className="text-[11px] text-slate-500 font-medium">
                Allow buyers to initiate WhatsApp chat when supported by system configuration.
              </span>
            </div>
            <input
              type="checkbox"
              checked={formData.allowWhatsApp}
              onChange={(e) => setFormData({ ...formData, allowWhatsApp: e.target.checked })}
              className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
            />
          </label>
        </div>
      </div>

      <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200 space-y-4">
        <h3 className="font-heading font-bold text-base text-slate-900">Preferred Contact Hours</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label htmlFor="pref-start-time" className="block text-xs font-bold text-slate-800">
              Preferred Start Time
            </label>
            <input
              id="pref-start-time"
              type="time"
              value={formData.preferredContactStart}
              onChange={(e) => setFormData({ ...formData, preferredContactStart: e.target.value })}
              className="w-full px-4 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white font-medium"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="pref-end-time" className="block text-xs font-bold text-slate-800">
              Preferred End Time
            </label>
            <input
              id="pref-end-time"
              type="time"
              value={formData.preferredContactEnd}
              onChange={(e) => setFormData({ ...formData, preferredContactEnd: e.target.value })}
              className="w-full px-4 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white font-medium"
            />
          </div>
        </div>
      </div>

      <div className="space-y-3 bg-white p-6 rounded-2xl border border-slate-200">
        <h3 className="font-heading font-bold text-base text-slate-900">
          Notification Preferences
        </h3>

        <label className="flex items-center gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={formData.notifyNewLeads}
            onChange={(e) => setFormData({ ...formData, notifyNewLeads: e.target.checked })}
            className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
          />
          <span className="text-xs font-bold text-slate-800">
            Send instant SMS &amp; Email alerts whenever a new buyer reveals my phone number
          </span>
        </label>

        <label className="flex items-center gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={formData.notifyFollowUpReminders}
            onChange={(e) =>
              setFormData({ ...formData, notifyFollowUpReminders: e.target.checked })
            }
            className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
          />
          <span className="text-xs font-bold text-slate-800">
            Receive weekly lead digest and follow-up reminders
          </span>
        </label>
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
            Continue to Final Review →
          </Button>
        </div>
      </div>
    </form>
  );
};
