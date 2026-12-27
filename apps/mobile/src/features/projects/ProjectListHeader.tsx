import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { RadioRow } from '@/features/ui/RadioRow';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SearchPill } from '@/features/ui/SearchPill';
import { Sheet } from '@/features/ui/Sheet';
import { FilterPill } from './FilterPill';
import {
  BEDROOMS,
  MAX_PROJECT_SEARCH,
  STAGES,
  withWords,
  type ProjectFilters,
} from './projectSearch';

interface ProjectListHeaderProps {
  filters: ProjectFilters;
  onChange: (change: { q?: string; stage?: string; bhk?: string }) => void;
  onPickCity: () => void;
}

/** The top of the all-projects list: the search words, then the stage, the bedrooms and the city as pills. */
export function ProjectListHeader({ filters, onChange, onPickCity }: ProjectListHeaderProps) {
  const [words, setWords] = useState(filters.q);
  const [shownWords, setShownWords] = useState(filters.q);
  const [asking, setAsking] = useState<'stage' | 'bedrooms' | null>(null);
  // Back or a new link changes the search under the field: show its words.
  if (filters.q !== shownWords) {
    setShownWords(filters.q);
    setWords(filters.q);
  }
  const type = (next: string) => {
    setWords(next);
    // Emptied, the field must not leave the list narrowed by words nobody can see.
    if (next === '' && filters.q !== '') onChange({ q: undefined });
  };
  const change = (next: { stage?: string; bhk?: string }) => {
    setAsking(null);
    onChange(withWords(words, next));
  };
  const pickCity = () => {
    change({});
    onPickCity();
  };
  const stage = STAGES.find((choice) => choice.value === filters.stage)?.label ?? '';

  return (
    <View>
      <ScreenHeader leading="back" title="New projects" subtitle="Unit types, prices and RERA details.">
        <View style={styles.search}>
          <SearchPill
            value={words}
            onChangeText={type}
            onSubmit={(q) => onChange({ q: q || undefined })}
            placeholder="Project, builder or area"
            maxLength={MAX_PROJECT_SEARCH}
          />
          <View style={styles.pills}>
            <FilterPill icon="clock" label={stage} said={`Stage, ${stage}`} isOn={filters.stage !== ''} onPress={() => setAsking('stage')} />
            <FilterPill
              icon="bed"
              label={filters.bedrooms ? bedroomWords(filters.bedrooms) : 'Bedrooms'}
              said={`Bedrooms, ${bedroomWords(filters.bedrooms)}`}
              isOn={filters.bedrooms !== ''}
              onPress={() => setAsking('bedrooms')}
            />
            <FilterPill
              icon="pin"
              label={filters.city || 'All cities'}
              said={`Location, ${filters.city || 'All cities'}`}
              isOn={filters.city !== ''}
              onPress={pickCity}
            />
          </View>
        </View>
      </ScreenHeader>
      <ChoiceSheet
        title="Stage"
        isVisible={asking === 'stage'}
        choices={STAGES}
        selected={filters.stage}
        onChoose={(value) => change({ stage: value || undefined })}
        onClose={() => setAsking(null)}
      />
      <ChoiceSheet
        title="Bedrooms"
        isVisible={asking === 'bedrooms'}
        choices={BEDROOMS.map(({ value }) => ({ value, label: bedroomWords(value) }))}
        selected={filters.bedrooms}
        onChoose={(value) => change({ bhk: value || undefined })}
        onClose={() => setAsking(null)}
      />
    </View>
  );
}

function bedroomWords(value: ProjectFilters['bedrooms']): string {
  if (value === '') return 'Any number';
  const label = BEDROOMS.find((choice) => choice.value === value)?.label ?? value;
  return value === '0' ? label : `${label} BHK`;
}

/** One question with one answer: a tap answers it and closes the sheet. */
function ChoiceSheet({
  title,
  isVisible,
  choices,
  selected,
  onChoose,
  onClose,
}: {
  title: string;
  isVisible: boolean;
  choices: readonly { value: string; label: string }[];
  selected: string;
  onChoose: (value: string) => void;
  onClose: () => void;
}) {
  return (
    <Sheet isVisible={isVisible} title={title} onClose={onClose}>
      <OverlapCard>
        <View accessibilityRole="radiogroup" accessibilityLabel={title}>
          {choices.map((choice) => (
            <RadioRow
              key={choice.value}
              label={choice.label}
              isSelected={selected === choice.value}
              onSelect={() => onChoose(choice.value)}
            />
          ))}
        </View>
      </OverlapCard>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  search: { gap: 10 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
