import type { ReactNode } from 'react';

export interface EmptyStateProps {
  title: string;
  description: string;
  icon?: ReactNode;
  action?: ReactNode;
}

export function EmptyState({ title, description, icon, action }: EmptyStateProps) {
  return (
    <div className="bg-surface-container-lowest p-8 rounded-2xl border border-dashed border-outline shadow-card flex flex-col items-center justify-center text-center min-h-[280px]">
      {icon ? (
        <div className="w-16 h-16 bg-surface-container-high rounded-full flex items-center justify-center mb-4 text-tertiary">
          {icon}
        </div>
      ) : (
        <div className="w-16 h-16 bg-surface-container-high rounded-full flex items-center justify-center mb-4 text-tertiary text-2xl font-bold">
          ?
        </div>
      )}
      <h3 className="text-xl font-bold text-on-surface mb-2">{title}</h3>
      <p className="text-sm text-on-surface-variant max-w-sm mb-6 leading-relaxed">{description}</p>
      {action && <div>{action}</div>}
    </div>
  );
}
