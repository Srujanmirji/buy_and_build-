import { useState, type ReactNode } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import { Sheet } from '@/features/ui/Sheet';
import { useColors } from '@/lib/useColors';
import { minTouch, textStyles } from '@/lib/theme';
import { dealOf, dealSearch, resultCount, type ListingDeal } from './deals';
import type { ListingPurpose } from './estate.client';
import { PROPERTY_TYPES } from './listingDisplay';
import { BUDGETS, COMMERCIAL_TYPES, PLOT_TYPES, toggled, type PgFor, type SearchFilters } from './searchFilters';
import { useListings } from './useListings';

type PropertyType = SearchFilters['propertyTypes'][number];

const BEDROOMS = [
  { id: '0', label: '1 RK' },
  { id: '1', label: '1' },
  { id: '2', label: '2' },
  { id: '3', label: '3' },
  { id: '4', label: '4+' },
];

const FURNISHING = [
  { id: 'fully_furnished', label: 'Furnished' },
  { id: 'semi_furnished', label: 'Semi-furnished' },
  { id: 'unfurnished', label: 'Unfurnished' },
] as const;

const PG_FOR: readonly { id: PgFor; label: string }[] = [
  { id: '', label: 'Anyone' },
  { id: 'men', label: 'Men' },
  { id: 'women', label: 'Women' },
];

/** The types each deal offers to narrow by; PGs have none. */
const DEAL_TYPES: Record<ListingDeal, readonly PropertyType[]> = {
  buy: ['apartment', 'villa', 'independent_house', 'duplex', 'penthouse', 'builder_floor', ...PLOT_TYPES, 'farmhouse'],
  rent: ['apartment', 'villa', 'independent_house', 'duplex', 'penthouse', 'builder_floor', 'serviced_apartment'],
  pg: [],
  commercial: COMMERCIAL_TYPES,
};

const BUDGET_TITLE: Record<ListingDeal, string> = {
  buy: 'Budget',
  rent: 'Monthly rent',
  pg: 'Rent per bed',
  commercial: 'Budget',
};

const typeLabel = (id: PropertyType) => PROPERTY_TYPES.find((type) => type.id === id)?.label ?? id;

export interface FilterSheetProps {
  isVisible: boolean;
  purpose: ListingPurpose;
  filters: SearchFilters;
  onApply: (next: SearchFilters) => void;
  onClose: () => void;
}

/**
 * The filters, in a sheet (screen 3). Edits are a draft until "Show N homes",
 * so Close really cancels; the count is the API's own for the draft. Only
 * filters the API supports are offered; sort lives on the results row.
 */
export function FilterSheet({ isVisible, purpose, filters, onApply, onClose }: FilterSheetProps) {
  const [draft, setDraft] = useState(filters);
  const [openedWith, setOpenedWith] = useState(filters);
  // Reopening after the search changed starts from the search, not a stale draft.
  if (filters !== openedWith) {
    setOpenedWith(filters);
    setDraft(filters);
  }
  const deal = dealOf(purpose, filters);
  const preview = useListings(purpose, draft, isVisible);
  const set = <K extends keyof SearchFilters>(key: K, value: SearchFilters[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  // Reset keeps what this search is (deal, place, words, order), clears the rest.
  const reset = () =>
    setDraft({ ...dealSearch(deal, filters.city, filters.q).filters, sort: filters.sort });

  const total = preview.data?.total;
  const isPg = deal === 'pg';
  const isCommercial = deal === 'commercial';

  return (
    <Sheet
      isVisible={isVisible}
      title="Filters"
      onClose={onClose}
      onReset={reset}
      footer={
        <Button
          label={total === undefined ? 'Show results' : `Show ${resultCount(deal, total)}`}
          onPress={() => onApply(draft)}
          isLoading={preview.isFetching && total === undefined}
        />
      }
    >
      <Section title={BUDGET_TITLE[deal]}>
        {BUDGETS[purpose].map((band) => (
          <Chip
            key={band.id}
            label={band.label}
            isSelected={draft.budget === band.id}
            onPress={() => set('budget', draft.budget === band.id ? '' : band.id)}
          />
        ))}
      </Section>

      {isPg ? (
        <>
          <Section title="Who it's for">
            {PG_FOR.map((option) => (
              <Chip
                key={option.id || 'anyone'}
                label={option.label}
                isSelected={draft.pgFor === option.id}
                onPress={() => set('pgFor', option.id)}
              />
            ))}
          </Section>
          <SwitchRow label="Meals included" value={draft.hasMeals} onChange={(value) => set('hasMeals', value)} />
        </>
      ) : null}

      {isPg || isCommercial ? null : (
        <Section title="Bedrooms">
          {BEDROOMS.map((option) => (
            <Chip
              key={option.id}
              label={option.label}
              isSelected={draft.bedrooms.includes(option.id)}
              onPress={() => set('bedrooms', toggled(draft.bedrooms, option.id))}
            />
          ))}
        </Section>
      )}

      {DEAL_TYPES[deal].length > 0 ? (
        <Section title="Property type">
          {DEAL_TYPES[deal].map((id) => (
            <Chip
              key={id}
              label={typeLabel(id)}
              isSelected={draft.propertyTypes.includes(id)}
              onPress={() => {
                const next = toggled(draft.propertyTypes, id);
                // Commercial with none ticked still means commercial, not every type.
                set('propertyTypes', isCommercial && next.length === 0 ? COMMERCIAL_TYPES : next);
              }}
            />
          ))}
        </Section>
      ) : null}

      {isCommercial ? null : (
        <Section title="Furnishing">
          {FURNISHING.map((option) => (
            <Chip
              key={option.id}
              label={option.label}
              isSelected={draft.furnishing.includes(option.id)}
              onPress={() => set('furnishing', toggled(draft.furnishing, option.id))}
            />
          ))}
        </Section>
      )}

      <View>
        <SwitchRow
          label="Verified sellers only"
          value={draft.isVerifiedOnly}
          onChange={(value) => set('isVerifiedOnly', value)}
        />
        <SwitchRow label="Posted by owners" value={draft.isOwnerOnly} onChange={(value) => set('isOwnerOnly', value)} />
        <SwitchRow
          label="With photos only"
          value={draft.hasPhotosOnly}
          onChange={(value) => set('hasPhotosOnly', value)}
        />
      </View>
    </Sheet>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const c = useColors();
  return (
    <View style={styles.section}>
      <Text style={[textStyles.headline, { color: c.ink }]} accessibilityRole="header">
        {title}
      </Text>
      <View style={styles.chips}>{children}</View>
    </View>
  );
}

function SwitchRow({ label, value, onChange }: { label: string; value: boolean; onChange: (next: boolean) => void }) {
  const c = useColors();
  return (
    <View style={[styles.switchRow, { borderTopColor: c.border }]}>
      <Text style={[textStyles.body, styles.switchLabel, { color: c.ink }]}>{label}</Text>
      <Switch
        value={value}
        onValueChange={onChange}
        accessibilityLabel={label}
        trackColor={{ true: c.ink, false: c.raised }}
        thumbColor={value ? c.page : c.muted}
        ios_backgroundColor={c.raised}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  switchRow: {
    minHeight: minTouch + 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  switchLabel: { flex: 1 },
});
