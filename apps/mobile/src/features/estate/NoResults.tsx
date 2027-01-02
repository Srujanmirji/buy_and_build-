import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { HousePanel } from '@/features/ui/HousePanel';
import { Icon } from '@/features/ui/Icon';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { radius, textStyles } from '@/lib/theme';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import type { ListingPurpose } from './estate.client';
import { SaveSearchButton } from './SaveSearchButton';
import type { SearchFilters } from './searchFilters';
import { relaxations } from './searchResults';

/** More than this is a longer list than the filters themselves. */
const MOST_SHOWN = 4;

export interface NoResultsProps {
  title: string;
  purpose: ListingPurpose;
  filters: SearchFilters;
  onChange: (filters: SearchFilters) => void;
  onClear: () => void;
  /** Another search that has some: it stands first among the changes. */
  elsewhere?: { title: string; note: string; onShow: () => void };
}

/** Nothing matches the search: one thing to change at a time, an alert for later, or a clean start. */
export function NoResults({
  title,
  purpose,
  filters,
  onChange,
  onClear,
  elsewhere,
}: NoResultsProps) {
  const c = useColors();
  const [note, setNote] = useState('');
  useAnnounce(note);
  const changes = relaxations(purpose, filters).map(({ title, note, patch }) => ({
    title,
    note,
    onShow: () => onChange({ ...filters, ...patch }),
  }));
  const options = [...(elsewhere ? [elsewhere] : []), ...changes].slice(0, MOST_SHOWN);

  return (
    <View>
      <HousePanel
        icon="search"
        title={title}
        message={
          options.length > 0
            ? 'Nothing matches all your picks today. Change one and see what opens up.'
            : 'Nothing is posted here today. Try another place.'
        }
      />
      {options.length > 0 ? (
        <OverlapCard>
          <SectionTitle title="Try changing one thing" />
          {options.map((option) => (
            <View key={option.title} style={styles.option}>
              <View style={styles.words}>
                <Text style={[textStyles.rowTitle, { color: c.ink }]}>{option.title}</Text>
                <Text style={[textStyles.note, { color: c.muted }]}>{option.note}</Text>
              </View>
              <Button
                label="Show"
                variant="soft"
                size="small"
                accessibilityLabel={`Show, ${option.title}`}
                onPress={option.onShow}
              />
            </View>
          ))}
        </OverlapCard>
      ) : null}
      <OverlapCard>
        <View style={styles.alert}>
          <View style={[styles.circle, { backgroundColor: c.tint }]}>
            <Icon name="bell" size={21} color={c.ink} />
          </View>
          <View style={styles.words}>
            <Text style={[textStyles.rowTitle, { color: c.ink }]}>Tell me when one comes up</Text>
            <Text style={[textStyles.note, { color: c.muted }]}>
              We save this search and send an alert
            </Text>
          </View>
        </View>
        <SaveSearchButton isLarge purpose={purpose} filters={filters} onNote={setNote} />
        {note ? (
          <Text style={[textStyles.note, styles.note, { color: c.muted }]}>{note}</Text>
        ) : null}
      </OverlapCard>
      <View style={styles.clear}>
        <Button label="Clear all filters" variant="secondary" onPress={onClear} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  option: {
    minHeight: 60,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  words: { flex: 1 },
  alert: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  circle: {
    width: 42,
    height: 42,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  note: { marginTop: 8 },
  clear: { marginTop: 12 },
});
