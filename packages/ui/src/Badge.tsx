import type { HTMLAttributes, ReactNode } from 'react';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: 'primary' | 'secondary' | 'neutral' | 'error';
  shape?: 'pill' | 'rounded';
  children: ReactNode;
}

export function Badge({
  variant = 'primary',
  shape = 'pill',
  children,
  className = '',
  ...props
}: BadgeProps) {
  const baseStyles = 'inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold border';

  const shapeStyles = {
    pill: 'rounded-full',
    rounded: 'rounded-md',
  };

  const variantStyles = {
    primary: 'border-blue-200 bg-blue-50 text-blue-800',
    secondary: 'border-amber-200 bg-amber-50 text-amber-800',
    neutral: 'bg-surface text-on-surface-variant border-outline-variant',
    error: 'bg-error-container text-on-error-container border-error/20',
  };

  return (
    <span
      className={`${baseStyles} ${shapeStyles[shape]} ${variantStyles[variant]} ${className}`}
      {...props}
    >
      {children}
    </span>
  );
}
