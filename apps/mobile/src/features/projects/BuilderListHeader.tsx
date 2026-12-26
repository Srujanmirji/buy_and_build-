import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SearchPill } from '@/features/ui/SearchPill';
import { MAX_BUILDER_SEARCH, type BuilderFilters } from './builderSearch';
import { FilterPill } from './FilterPill';
import { withWords } from './projectSearch';

interface BuilderListHeaderProps {
  filters: BuilderFilters;
  onChange: (change: { q?: string; city?: string; verified?: string }) => void;
  onPickCity: () => void;
}

/** The top of the builders list: the name, then the city and whose papers we have seen, as pills. */
export function BuilderListHeader({ filters, onChange, onPickCity }: BuilderListHeaderProps) {
  const [words, setWords] = useState(filters.q);
  const [shownWords, setShownWords] = useState(filters.q);
  // Back or a new link changes the search under the field: show its words.
  if (filters.q !== shownWords) {
    setShownWords(filters.q);
    setWords(filters.q);
  }
  const change = (next: { city?: string; verified?: string }) => onChange(withWords(words, next));
  const city = filters.city || 'Any city';

  return (
    <ScreenHeader leading="back" title="Builders" subtitle="Everyone here has a live project.">
      <View style={styles.search}>
        <SearchPill
          value={words}
          onChangeText={(next) => {
            setWords(next);
            // Emptied, the field must not leave the list narrowed by words nobody can see.
            if (next === '' && filters.q !== '') onChange({ q: undefined });
          }}
          onSubmit={(q) => onChange({ q: q || undefined })}
          placeholder="Builder name"
          maxLength={MAX_BUILDER_SEARCH}
        />
        <View style={styles.pills}>
          <FilterPill
            icon="pin"
            label={city}
            said={`City, ${city}`}
            isOn={filters.city !== ''}
            onPress={() => {
              change({});
              onPickCity();
            }}
          />
          {filters.city ? (
            <FilterPill icon="close" label="Any city" said="Show any city" isOn={false} onPress={() => change({ city: undefined })} />
          ) : null}
          <FilterPill
            icon="document"
            label="Papers checked"
            said="Only builders whose papers we checked"
            isOn={filters.isVerifiedOnly}
            isSwitch
            onPress={() => change({ verified: filters.isVerifiedOnly ? undefined : 'true' })}
          />
        </View>
      </View>
    </ScreenHeader>
  );
}

const styles = StyleSheet.create({
  search: { gap: 10 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
