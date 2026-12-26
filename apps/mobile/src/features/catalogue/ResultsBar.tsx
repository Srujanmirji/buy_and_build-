import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocation } from '@/features/location/locationStore';
import { RadioList } from '@/features/reveals/CardParts';
import { Button } from '@/features/ui/Button';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { Sheet } from '@/features/ui/Sheet';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { MaterialFilterSheet } from './MaterialFilterSheet';
import {
  SORT_LABELS,
  SORT_SHORT,
  atPincode,
  filterCount,
  type MaterialSort,
  type ShelfChoices,
} from './materialFilters';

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

/** Filters and the order, over Material search's results; and what the two buttons open. */
export function ResultsBar({
  q,
  category,
  name,
  choices,
  onChange,
  onSetPincode,
}: ResultsBarProps) {
  const { pincode } = useLocation();
  const [open, setOpen] = useState<'filters' | 'sort' | null>(null);
  const applied = atPincode(choices, pincode);
  const filters = filterCount(applied);
  const close = () => setOpen(null);

  return (
    <View style={styles.bar}>
      <Button
        size="pill"
        variant="secondary"
        icon="tune"
        label={filters > 0 ? `Filters (${filters})` : 'Filters'}
        accessibilityLabel={filters > 0 ? `Filters, ${filters} on` : 'Filters'}
        onPress={() => setOpen('filters')}
      />
      <Button
        size="pill"
        variant="secondary"
        icon="sort"
        label={SORT_SHORT[applied.sort]}
        accessibilityLabel={`Sort by, ${SORT_LABELS[applied.sort]}`}
        onPress={() => setOpen('sort')}
      />
      <Sheet isVisible={open === 'sort'} title="Sort by" onClose={close}>
        <SortForm
          applied={applied.sort}
          hasPincode={pincode !== null}
          onShow={(sort) => {
            close();
            onChange({ ...choices, sort });
          }}
          onSetPincode={() => {
            close();
            onSetPincode();
          }}
        />
      </Sheet>
      <MaterialFilterSheet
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

interface SortFormProps {
  applied: MaterialSort;
  hasPincode: boolean;
  onShow: (sort: MaterialSort) => void;
  onSetPincode: () => void;
}

/** Mounted with the sheet, so each opening starts from the order in use. */
function SortForm({ applied, hasPincode, onShow, onSetPincode }: SortFormProps) {
  const c = useColors();
  const [sort, setSort] = useState(applied);
  return (
    <View style={styles.form}>
      <OverlapCard>
        <RadioList<MaterialSort>
          isRuled
          question="Sort by"
          options={(Object.keys(SORT_LABELS) as MaterialSort[]).map((id) => ({
            id,
            label: SORT_LABELS[id],
            isDisabled: !hasPincode && id !== 'relevance',
          }))}
          selected={sort}
          onSelect={setSort}
        />
      </OverlapCard>
      {hasPincode ? null : (
        <>
          <Text style={[textStyles.body, { color: c.ink }]}>
            Set your pincode to sort by price.
          </Text>
          <Button label="Set pincode" variant="secondary" onPress={onSetPincode} />
        </>
      )}
      <Button label="Show results" onPress={() => onShow(sort)} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  form: { gap: 14 },
});
