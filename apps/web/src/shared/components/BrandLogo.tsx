import { Link } from 'react-router';

/**
 * The Buy N Build lockup.
 *
 * Was an orange square containing the letter N, defined twice — once in
 * Header, once in MobileHeader — so the brand could drift between the desktop
 * and mobile views. One definition now.
 *
 * The mark is white on transparency rather than the supplied JPEG, whose
 * background is #EF4A06 while the brand orange is #FF6E42. Close enough to look
 * like a mistake sitting next to a brand-coloured button, so the badge supplies
 * the colour and the artwork supplies only the shape.
 *
 * The wordmark stays beside it. "bnb" is the mark, but nobody has heard of Buy
 * N Build yet — recognition has to be earned before the name can be dropped.
 */
interface BrandLogoProps {
  /** Mobile headers run shorter than desktop ones. */
  compact?: boolean;
}

export function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <Link
      to="/"
      aria-label="Buy N Build — home"
      className={`flex shrink-0 items-center gap-2.5 whitespace-nowrap font-heading font-extrabold tracking-[-0.035em] text-brand-ink ${
        compact ? 'text-lg' : 'text-xl lg:text-2xl'
      }`}
    >
      <span
        aria-hidden="true"
        className={`inline-flex items-center justify-center rounded-[10px] bg-primary-container shadow-[0_6px_16px_rgba(255,110,66,0.22)] ${
          compact ? 'h-8 px-2' : 'h-9 px-2.5'
        }`}
      >
        <img
          src="/logo-mark.png"
          alt=""
          /* Fixed height, auto width: the mark is 2:1 and squashing it into a
             square is what made the old letter-N badge necessary. */
          className={compact ? 'h-3.5 w-auto' : 'h-4 w-auto'}
          width={624}
          height={312}
          // Kept out of the way of the page's main photo.
          fetchPriority="low"
        />
      </span>
      <span className="whitespace-nowrap leading-none">Buy N Build</span>
    </Link>
  );
}
