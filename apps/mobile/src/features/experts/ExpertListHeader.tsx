import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SearchPill } from '@/features/ui/SearchPill';
import { pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { ExpertRoleTiles } from './ExpertRoleTiles';
import { expertSearchChange, MAX_EXPERT_SEARCH, type ExpertFilters } from './expertSearch';

interface ExpertListHeaderProps {
  filters: ExpertFilters;
  onChange: (change: { q?: string; type?: string }) => void;
}

/** The top of the experts list: the search words and the kinds of expert. */
export function ExpertListHeader({ filters, onChange }: ExpertListHeaderProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [words, setWords] = useState(filters.q);
  const [shownWords, setShownWords] = useState(filters.q);
  // Back or a new link changes the search under the field: show its words.
  if (filters.q !== shownWords) {
    setShownWords(filters.q);
    setWords(filters.q);
  }
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
  // A kind typed by its name is shown by its tile, so the field is emptied.
  const search = (text: string, tapped?: { type: string | undefined }) => {
    const change = expertSearchChange(text);
    if (change.type) setWords('');
    onChange({ ...change, ...tapped });
  };

  return (
    <View>
      <ScreenHeader
        leading="back"
        title="Expert consultants"
        subtitle="Advice before you buy or build."
      >
        <SearchPill
          value={words}
          onChangeText={(next) => {
            setWords(next);
            // Emptied, the field must not leave the list narrowed by words nobody can see.
            if (next === '' && filters.q !== '') onChange({ q: undefined });
          }}
          onSubmit={(q) => search(q)}
          placeholder="Name or kind of expert"
          maxLength={MAX_EXPERT_SEARCH}
        />
      </ScreenHeader>
      <View style={[styles.kinds, sides]}>
        <Text style={[textStyles.titleSmall, { color: c.ink }]} accessibilityRole="header">
          What do you need help with?
        </Text>
        <ExpertRoleTiles
          selected={filters.type}
          onSelect={(type) => search(words, { type: type || undefined })}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  kinds: { marginTop: 20, gap: 12 },
});
