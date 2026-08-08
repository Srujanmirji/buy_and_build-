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
    primary: 'bg-primary-container/10 text-primary-container border-primary-container/20',
    secondary:
      'bg-secondary-container/20 text-on-secondary-container border-secondary-container/30',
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
