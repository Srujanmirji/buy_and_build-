import React from 'react';
import { MarketplaceIcon } from '../../../../shared/components/MarketplaceIcon';

interface PrivacyBadgeProps {
  type: 'private' | 'public';
  label?: string;
}

export const PrivacyBadge: React.FC<PrivacyBadgeProps> = ({ type, label }) => {
  if (type === 'private') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold border border-slate-200">
        <MarketplaceIcon name="lock" className="inline h-3.5 w-3.5 align-text-bottom" />{' '}
        {label || 'Private — Verification Only'}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-[10px] font-bold border border-emerald-200">
      <MarketplaceIcon name="eye" className="inline h-3.5 w-3.5 align-text-bottom" />{' '}
      {label || 'Publicly Visible on Profile'}
    </span>
  );
};
