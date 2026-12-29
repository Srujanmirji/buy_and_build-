import type { HTMLAttributes } from 'react';

export interface SkeletonProps extends HTMLAttributes<HTMLDivElement> {
  variant?: 'text' | 'circular' | 'rectangular';
  width?: string;
  height?: string;
}

export function Skeleton({
  variant = 'text',
  width,
  height,
  className = '',
  style,
  ...props
}: SkeletonProps) {
  // `appear-late` comes from the app's stylesheet: a short wait shows nothing.
  const baseStyles = 'animate-pulse appear-late bg-surface-container-high';

  const variantStyles = {
    text: 'h-4 w-full rounded',
    circular: 'rounded-full w-12 h-12',
    rectangular: 'rounded-xl w-full h-32',
  };

  return (
    <div
      aria-hidden="true"
      className={`${baseStyles} ${variantStyles[variant]} ${className}`}
      style={{
        width: width || style?.width,
        height: height || style?.height,
        ...style,
      }}
      {...props}
    />
  );
}
