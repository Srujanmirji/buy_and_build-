import React, { useState } from 'react';
import { Card } from '@buybuild/ui/Card';
import { Badge } from '@buybuild/ui/Badge';
import { Button } from '@buybuild/ui/Button';
import type { AgentType } from '../../types';
import { MarketplaceIcon } from '../../../../shared/components/MarketplaceIcon';
import { type MarketplaceIconName } from '../../../../shared/components/MarketplaceIcon';

interface AgentTypeStepProps {
  initialType: AgentType;
  onNext: (selectedType: AgentType) => void;
  onSaveDraft: () => void;
}

interface AgentTypeInfo {
  type: AgentType;
  title: string;
  badge: string;
  icon: MarketplaceIconName;
  whoItIsFor: string;
  requiredVerification: string;
  supportingDocuments: string;
  publicProfileAvailability: string;
  teamManagementAvailability: string;
}

const AGENT_TYPES: AgentTypeInfo[] = [
  {
    type: 'independent_agent',
    title: 'Independent Agent',
    badge: 'Most Popular',
    icon: 'user',
    whoItIsFor: 'Individual real estate brokers & independent consultants operating on their own.',
    requiredVerification: 'Identity (Aadhaar/PAN) & Contact Verification',
    supportingDocuments: 'Government ID & Address Proof',
    publicProfileAvailability: 'Full Individual Public Profile Enabled',
    teamManagementAvailability: 'Solo Profile Only',
  },
  {
    type: 'agency_owner',
    title: 'Agency Owner / Principal Broker',
    badge: 'Team Enabled',
    icon: 'building',
    whoItIsFor: 'Founders, managing partners, and principal brokers running a real estate firm.',
    requiredVerification: 'Company GSTIN/Trade License & Owner KYC',
    supportingDocuments: 'Firm Registration, Owner PAN/Aadhaar & Office Lease',
    publicProfileAvailability: 'Agency Public Profile + Owner Representative',
    teamManagementAvailability: 'Full Team Management & Member Invites',
  },
  {
    type: 'agency_team_member',
    title: 'Agency Team Member / Associate',
    badge: 'Approval Needed',
    icon: 'users',
    whoItIsFor: 'Licensed brokers and associates working under a registered agency firm.',
    requiredVerification: 'Personal Identity KYC & Agency Authorization Letter',
    supportingDocuments: 'ID Proof & Authorization Letter from Agency Owner',
    publicProfileAvailability: 'Individual Profile linked under Agency Brand',
    teamManagementAvailability: 'Member Access (Requires Agency Owner Approval)',
  },
  {
    type: 'property_consultant',
    title: 'Property Consultant / Advisory',
    badge: 'Advisory Role',
    icon: 'chart',
    whoItIsFor: 'Real estate advisors specializing in high-value investment portfolios.',
    requiredVerification: 'Personal KYC & Professional Certification',
    supportingDocuments: 'ID Proof & Advisory Experience Credential',
    publicProfileAvailability: 'Full Advisory Profile Enabled',
    teamManagementAvailability: 'Solo Advisory Profile',
  },
  {
    type: 'developer_representative',
    title: 'Developer Representative',
    badge: 'Corporate',
    icon: 'building',
    whoItIsFor:
      'Sales leads and official marketing executives representing real estate developers.',
    requiredVerification: 'Corporate Employer Authorization & Project Assignment',
    supportingDocuments: 'Developer Auth Letter & Company ID Card',
    publicProfileAvailability: 'Verified Representative Badge on Developer Projects',
    teamManagementAvailability: 'Project Lead Console Only',
  },
  {
    type: 'builder_representative',
    title: 'Builder Representative',
    badge: 'Construction',
    icon: 'crane',
    whoItIsFor: 'Direct sales managers representing home builders and township developers.',
    requiredVerification: 'Builder Authorization Letter & Company Verification',
    supportingDocuments: 'Corporate Authorization & Builder License',
    publicProfileAvailability: 'Builder Sales Representative Profile',
    teamManagementAvailability: 'Builder Sales Unit Console',
  },
];

export const AgentTypeStep: React.FC<AgentTypeStepProps> = ({
  initialType,
  onNext,
  onSaveDraft,
}) => {
  const [selectedType, setSelectedType] = useState<AgentType>(initialType);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onNext(selectedType);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6" data-testid="step-agent-type">
      <div className="border-b border-slate-200 pb-4">
        <Badge variant="primary" className="bg-amber-500 text-brand-ink font-black mb-2">
          STEP 1 OF 9
        </Badge>
        <h2 className="font-heading font-black text-2xl text-slate-900">
          Select Your Real Estate Agent Profile Type
        </h2>
        <p className="text-xs text-slate-600 font-medium mt-1">
          Choose the category that best describes your real estate practice. This configures
          required documents and public profile badges.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {AGENT_TYPES.map((item) => {
          const isSelected = selectedType === item.type;
          return (
            <Card
              key={item.type}
              onClick={() => setSelectedType(item.type)}
              className={`p-6 cursor-pointer border-2 transition-all flex flex-col justify-between rounded-2xl ${
                isSelected
                  ? 'border-amber-500 bg-amber-50/40 ring-2 ring-amber-400/20 shadow-md'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <MarketplaceIcon name={item.icon} className="h-8 w-8 shrink-0 text-amber-600" />
                    <div>
                      <h3 className="font-heading font-bold text-base text-slate-900">
                        {item.title}
                      </h3>
                      <Badge variant="neutral" className="text-[10px] bg-slate-100 text-slate-700">
                        {item.badge}
                      </Badge>
                    </div>
                  </div>
                  <input
                    type="radio"
                    name="agentType"
                    checked={isSelected}
                    onChange={() => setSelectedType(item.type)}
                    className="w-5 h-5 accent-amber-500 cursor-pointer"
                  />
                </div>

                <p className="text-xs text-slate-600 font-medium leading-relaxed">
                  {item.whoItIsFor}
                </p>

                <div className="space-y-1.5 pt-3 border-t border-slate-100 text-xs">
                  <div className="flex items-start gap-1.5">
                    <span className="text-emerald-700 font-bold">
                      <MarketplaceIcon
                        name="check"
                        className="inline h-3.5 w-3.5 align-text-bottom"
                      />{' '}
                      Verification:
                    </span>
                    <span className="text-slate-700">{item.requiredVerification}</span>
                  </div>
                  <div className="flex items-start gap-1.5">
                    <span className="text-amber-700 font-bold">
                      <MarketplaceIcon
                        name="file"
                        className="inline h-3.5 w-3.5 align-text-bottom"
                      />{' '}
                      Documents:
                    </span>
                    <span className="text-slate-700">{item.supportingDocuments}</span>
                  </div>
                </div>
              </div>

              {item.type === 'agency_team_member' && isSelected && (
                <div className="mt-4 p-3 bg-amber-100/70 border border-amber-300 rounded-xl text-[11px] font-bold text-amber-950">
                  ℹ️ Selecting Agency Team Member will require an authorization letter from your
                  Agency Owner. It does not automatically grant administrative access.
                </div>
              )}
            </Card>
          );
        })}
      </div>

      <div className="flex items-center justify-between pt-6 border-t border-slate-200">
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
          Continue to Account Details →
        </Button>
      </div>
    </form>
  );
};
