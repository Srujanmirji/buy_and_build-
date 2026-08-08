import type { HTMLAttributes, ReactNode } from 'react';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  children: ReactNode;
}

export function Card({
  interactive = false,
  padding = 'md',
  children,
  className = '',
  ...props
}: CardProps) {
  const baseStyles =
    'bg-surface-container-lowest rounded-xl border border-outline-variant shadow-[0px_4px_20px_rgba(16,29,45,0.05)] overflow-hidden';

  const interactiveStyles = interactive
    ? 'hover:shadow-[0px_8px_30px_rgba(16,29,45,0.1)] transition-shadow cursor-pointer'
    : '';

  const paddingStyles = {
    none: 'p-0',
    sm: 'p-4',
    md: 'p-6',
    lg: 'p-8',
  };

  return (
    <div
      className={`${baseStyles} ${interactiveStyles} ${paddingStyles[padding]} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
