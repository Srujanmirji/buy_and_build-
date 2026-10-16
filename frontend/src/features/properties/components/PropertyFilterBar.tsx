import {
  AVAILABILITY_OPTIONS,
  BHK_OPTIONS,
  FURNISHING_OPTIONS,
  POSSESSION_OPTIONS,
  activeFilterCount,
  toggleBhk,
  type PropertyFilterState,
} from '../propertyFilters';

interface PropertyFilterBarProps {
  state: PropertyFilterState;
  tab: 'buy' | 'rent' | 'commercial' | 'plots';
  onChange: (next: Partial<PropertyFilterState>) => void;
  onClear: () => void;
}

const PILL =
  'px-3.5 py-1.5 min-h-11 rounded-full text-xs font-bold transition-colors cursor-pointer border shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink';
const PILL_ON = 'bg-brand-ink text-white border-brand-ink shadow-sm';
const PILL_OFF = 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100';

function Pill({
  label,
  isOn,
  onToggle,
}: {
  label: string;
  isOn: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={isOn}
      onClick={onToggle}
      className={`${PILL} ${isOn ? PILL_ON : PILL_OFF}`}
    >
      {label}
    </button>
  );
}

/**
 * The filters under the search box.
 *
 * Every pill here changes the results. The bar used to carry seven pills that
 * lit up and filtered nothing; a control that does nothing teaches people the
 * page does not work.
 */
export function PropertyFilterBar({ state, tab, onChange, onClear }: PropertyFilterBarProps) {
  const isHome = tab === 'buy' || tab === 'rent';
  const activeCount = activeFilterCount(state);

  return (
    <div
      role="group"
      aria-label="Filter properties"
      className="max-w-7xl mx-auto flex items-center gap-2 overflow-x-auto scrollbar-none"
    >
      <span className="text-xs font-extrabold text-slate-500 uppercase tracking-wider shrink-0 mr-1">
        Filters
      </span>

      {/*
        First, not last: on a phone the bar scrolls sideways, and a filter
        switched on by a shared link could be out of sight. The count says
        something is narrowing the results before anyone has to scroll.
      */}
      {activeCount > 0 && (
        <button
          type="button"
          onClick={onClear}
          className="px-3 min-h-11 text-xs font-bold text-slate-700 underline underline-offset-2 shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-brand-ink"
        >
          Clear filters ({activeCount})
        </button>
      )}

      {isHome &&
        BHK_OPTIONS.map((option) => (
          <Pill
            key={option.value}
            label={option.label}
            isOn={state.bhk.split(',').includes(option.value)}
            onToggle={() => onChange({ bhk: toggleBhk(state.bhk, option.value) })}
          />
        ))}

      {isHome && (
        <select
          aria-label="Furnishing"
          value={state.furnishing}
          onChange={(event) => onChange({ furnishing: event.target.value })}
          className={`${PILL} ${state.furnishing ? PILL_ON : PILL_OFF} pr-2`}
        >
          {FURNISHING_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}

      {tab === 'rent'
        ? AVAILABILITY_OPTIONS.map((option) => (
            <Pill
              key={option.value}
              label={option.label}
              isOn={state.available === option.value}
              onToggle={() =>
                onChange({ available: state.available === option.value ? '' : option.value })
              }
            />
          ))
        : POSSESSION_OPTIONS.map((option) => (
            <Pill
              key={option.value}
              label={option.label}
              isOn={state.possession === option.value}
              onToggle={() =>
                onChange({ possession: state.possession === option.value ? '' : option.value })
              }
            />
          ))}

      <Pill
        label="Owner listings"
        isOn={state.ownerOnly}
        onToggle={() => onChange({ ownerOnly: !state.ownerOnly })}
      />
      <Pill
        label="Verified"
        isOn={state.verifiedOnly}
        onToggle={() => onChange({ verifiedOnly: !state.verifiedOnly })}
      />
    </div>
  );
}
