import React from 'react';
import type { ApplicationStatus } from '../../types';

interface StatusBadgeProps {
  status: ApplicationStatus;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status }) => {
  const statusConfig: Record<
    ApplicationStatus,
    { label: string; bg: string; text: string; border: string; icon: string }
  > = {
    not_started: {
      label: 'Not Started',
      bg: 'bg-slate-100',
      text: 'text-slate-700',
      border: 'border-slate-300',
      icon: '⚪',
    },
    draft: {
      label: 'Draft Saved',
      bg: 'bg-amber-50',
      text: 'text-amber-900',
      border: 'border-amber-300',
      icon: '📝',
    },
    submitted: {
      label: 'Application Submitted',
      bg: 'bg-sky-50',
      text: 'text-sky-900',
      border: 'border-sky-300',
      icon: '📬',
    },
    identity_review: {
      label: 'Identity Review',
      bg: 'bg-indigo-50',
      text: 'text-indigo-900',
      border: 'border-indigo-300',
      icon: '🪪',
    },
    professional_review: {
      label: 'Professional Review',
      bg: 'bg-purple-50',
      text: 'text-purple-900',
      border: 'border-purple-300',
      icon: '🏢',
    },
    more_info_required: {
      label: 'More Information Required',
      bg: 'bg-orange-50',
      text: 'text-orange-950',
      border: 'border-orange-300',
      icon: '⚠️',
    },
    approved: {
      label: 'Approved & Active Agent',
      bg: 'bg-emerald-100',
      text: 'text-emerald-950',
      border: 'border-emerald-400',
      icon: '✅',
    },
    rejected: {
      label: 'Application Rejected',
      bg: 'bg-rose-50',
      text: 'text-rose-900',
      border: 'border-rose-300',
      icon: '❌',
    },
    temporarily_suspended: {
      label: 'Temporarily Suspended',
      bg: 'bg-zinc-100',
      text: 'text-zinc-900',
      border: 'border-zinc-400',
      icon: '⏸️',
    },
    reverification_required: {
      label: 'Reverification Required',
      bg: 'bg-yellow-100',
      text: 'text-yellow-950',
      border: 'border-yellow-400',
      icon: '🔄',
    },
  };

  const cfg = statusConfig[status] || statusConfig.draft;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${cfg.bg} ${cfg.text} ${cfg.border}`}
    >
      <span>{cfg.icon}</span>
      <span>{cfg.label}</span>
    </span>
  );
};
