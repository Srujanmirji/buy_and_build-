import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BarButton } from '@/features/estate/BarButton';
import { useLocation } from '@/features/location/locationStore';
import { Button } from '@/features/ui/Button';
import { RadioRow } from '@/features/ui/RadioRow';
import { Sheet } from '@/features/ui/Sheet';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { MaterialFilterPage } from './MaterialFilterPage';
import {
  SORT_LABELS,
  SORT_SHORT,
  atPincode,
  filterCount,
  productCount,
  type MaterialSort,
  type ShelfChoices,
} from './materialFilters';
import { useShelfCount } from './useCatalogue';

interface ResultsBarProps {
  q: string;
  category: string | null;
  /** What is being narrowed: "Cement". */
  name: string;
  choices: ShelfChoices;
  onChange: (next: ShelfChoices) => void;
  /** Sorting by price needs one first. */
  onSetPincode: () => void;
}

/** "4 products", Filters and the order, over Material search's results; and what the two buttons open. */
export function ResultsBar({
  q,
  category,
  name,
  choices,
  onChange,
  onSetPincode,
}: ResultsBarProps) {
  const c = useColors();
  const { pincode } = useLocation();
  const [open, setOpen] = useState<'filters' | 'sort' | null>(null);
  const { data: count } = useShelfCount({ q, category, choices });
  const applied = atPincode(choices, pincode);
  const filters = filterCount(applied);
  const close = () => setOpen(null);
  const choose = (sort: MaterialSort) => {
    close();
    onChange({ ...choices, sort });
  };

  return (
    <View style={styles.bar}>
      <Text
        style={[textStyles.price, styles.count, { color: c.ink }]}
        accessibilityLiveRegion="polite"
      >
        {count !== undefined && Number.isFinite(count) ? productCount(count) : ''}
      </Text>
      <BarButton
        size="bar"
        icon="filter"
        label={filters > 0 ? `Filters (${filters})` : 'Filters'}
        accessibilityLabel={filters > 0 ? `Filters, ${filters} on` : 'Filters'}
        onPress={() => setOpen('filters')}
        style={[styles.boxed, { borderColor: c.controlLine }]}
      />
      <BarButton
        size="bar"
        trailingIcon="chevronDown"
        label={SORT_SHORT[applied.sort]}
        accessibilityLabel={`Sort by, ${SORT_LABELS[applied.sort]}`}
        onPress={() => setOpen('sort')}
        style={[styles.boxed, { borderColor: c.controlLine }]}
      />
      <Sheet isVisible={open === 'sort'} title="Sort by" onClose={close}>
        <View accessibilityRole="radiogroup" accessibilityLabel="Sort by" style={styles.options}>
          {(Object.keys(SORT_LABELS) as MaterialSort[]).map((sort) => (
            <RadioRow
              key={sort}
              tone="materials"
              label={SORT_LABELS[sort]}
              isSelected={sort === applied.sort}
              isDisabled={pincode === null && sort !== 'relevance'}
              onSelect={() => choose(sort)}
            />
          ))}
        </View>
        {pincode === null ? (
          <View style={styles.noPincode}>
            <Text style={[textStyles.bodySmall, { color: c.ink }]}>
              Set your pincode to sort by price.
            </Text>
            <Button
              label="Set pincode"
              variant="secondary"
              onPress={() => {
                close();
                onSetPincode();
              }}
            />
          </View>
        ) : null}
      </Sheet>
      <MaterialFilterPage
        isVisible={open === 'filters'}
        q={q}
        category={category}
        name={name}
        choices={choices}
        onClose={close}
        onApply={(next) => {
          close();
          onChange(next);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  count: { flexGrow: 1 },
  // Search's own bar button, in a box of its own width as drawn.
  boxed: {
    flex: 0,
    paddingHorizontal: 14,
    borderWidth: 1.5,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  options: { marginTop: -4, marginBottom: 18 },
  noPincode: { gap: 12, marginBottom: 18 },
});
