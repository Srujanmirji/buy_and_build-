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
    'inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl font-bold tracking-[-0.01em] transition-[transform,background-color,border-color,color,box-shadow] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50';

  const variantStyles = {
    primary:
      'bg-primary-container text-on-primary-container shadow-[0_8px_20px_rgba(255,110,66,0.22)] hover:-translate-y-0.5 hover:bg-amber-600 hover:shadow-[0_12px_26px_rgba(255,110,66,0.28)] focus-visible:ring-primary-container',
    secondary:
      'bg-primary text-on-primary shadow-[0_8px_20px_rgba(0,78,114,0.18)] hover:-translate-y-0.5 hover:bg-blue-600 focus-visible:ring-primary',
    outline:
      'border border-primary/35 bg-transparent text-primary hover:border-primary hover:bg-secondary-fixed focus-visible:ring-primary',
    ghost: 'bg-transparent text-primary hover:bg-secondary-fixed focus-visible:ring-primary',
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
  const hasTextColorOverride =
    /(?:^|\s)text-(?:white|black|transparent|current|inherit|slate-|gray-|red-|orange-|amber-|yellow-|green-|emerald-|teal-|cyan-|sky-|blue-|indigo-|violet-|purple-|fuchsia-|pink-|rose-|brand-|on-|primary|secondary|tertiary|error)/.test(
      className,
    );
  if (hasTextColorOverride) {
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
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
          <span>Loading...</span>
        </span>
      ) : (
        children
      )}
    </button>
  );
}
