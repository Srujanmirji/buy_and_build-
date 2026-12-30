import { useIsHydrated } from '../../../shared/hooks/use-is-hydrated';
import { COMPARE, readList, useBrowserList, writeList } from '../../../shared/lib/browser-lists';

interface CompareButtonProps {
  listingCode: string;
  title: string;
}

/**
 * Adds a listing to this browser's comparison, up to three. A fourth is
 * refused with a reason rather than silently dropping the oldest.
 */
export function CompareButton({ listingCode, title }: CompareButtonProps) {
  const isHydrated = useIsHydrated();
  const chosen = useBrowserList<string>(COMPARE.key);
  const isChosen = chosen.includes(listingCode);
  const isFull = !isChosen && chosen.length >= COMPARE.max;

  function toggle() {
    const current = readList<string>(COMPARE.key);
    writeList(
      COMPARE.key,
      isChosen
        ? current.filter((code) => code !== listingCode)
        : [...current, listingCode].slice(0, COMPARE.max),
    );
  }

  return (
    <button
      type="button"
      className="property-compare-button"
      aria-pressed={isChosen}
      aria-label={`${isChosen ? 'Remove from' : 'Add to'} compare: ${title}`}
      disabled={!isHydrated || isFull}
      title={isFull ? `You can compare up to ${COMPARE.max} properties` : undefined}
      onClick={toggle}
    >
      {isChosen ? 'Comparing' : isFull ? `Compare full (${COMPARE.max})` : 'Compare'}
    </button>
  );
}
