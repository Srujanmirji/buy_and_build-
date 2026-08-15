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
    'overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-lowest shadow-card';

  const interactiveStyles = interactive
    ? 'cursor-pointer transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-1 hover:border-blue-200 hover:shadow-card-hover'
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
