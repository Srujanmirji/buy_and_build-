import { tintFor } from './MaterialsStorefront';

/** A seller's initials on their own colour, so each shop is easy to tell apart. */
export function SellerMonogram({ name, className = 'h-12 w-12 text-base' }: { name: string; className?: string }) {
  const initials = name
    .split(/\s+/)
    .filter((word) => /^[A-Za-z0-9]/.test(word))
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join('');

  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br font-black text-white shadow-sm ${tintFor(name)} ${className}`}
    >
      {initials || '•'}
    </span>
  );
}
