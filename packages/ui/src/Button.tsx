import type { ButtonHTMLAttributes, ReactNode } from 'react';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  children: ReactNode;
}

export function Button({
  variant = 'primary',
  size = 'md',
  isLoading = false,
  children,
  className = '',
  disabled,
  type = 'button',
  ...props
}: ButtonProps) {
  const baseStyles =
    'inline-flex items-center justify-center font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 min-h-[44px] rounded-lg cursor-pointer';

  const variantStyles = {
    primary:
      'bg-primary-container text-on-primary-container hover:bg-primary focus-visible:ring-primary-container',
    secondary:
      'bg-secondary-container text-on-secondary-container hover:bg-secondary-fixed-dim focus-visible:ring-secondary-container',
    outline:
      'border border-primary-container text-primary-container bg-transparent hover:bg-surface-container-low focus-visible:ring-primary-container',
    ghost:
      'bg-transparent text-primary-container hover:bg-surface-container-low focus-visible:ring-primary-container',
  };

  const sizeStyles = {
    sm: 'px-3 py-1.5 text-xs min-h-[36px]',
    md: 'px-4 py-2 text-sm min-h-[44px]',
    lg: 'px-6 py-3 text-base min-h-[48px]',
  };

  let computedVariantClass = variantStyles[variant];
  if (className.includes('bg-')) {
    computedVariantClass = computedVariantClass.replace(/\bbg-[^\s]+/g, '').trim();
  }
  if (className.includes('text-')) {
    computedVariantClass = computedVariantClass.replace(/\btext-[^\s]+/g, '').trim();
  }

  return (
    <button
      type={type}
      disabled={disabled || isLoading}
      className={`${baseStyles} ${computedVariantClass} ${sizeStyles[size]} ${className}`}
      {...props}
    >
      {isLoading ? (
        <span className="flex items-center gap-2">
          <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
          <span>Loading...</span>
        </span>
      ) : (
        children
      )}
    </button>
  );
}
