import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Chip } from '@/features/ui/Chip';
import { Icon } from '@/features/ui/Icon';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SearchPill } from '@/features/ui/SearchPill';
import { minTouch, pageEdge, radius, stackFromScale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import {
  BEDROOMS,
  MAX_PROJECT_SEARCH,
  STAGES,
  withWords,
  type ProjectFilters,
} from './projectSearch';

/** The filter card sits this far up into the tint. */
const LIFT = 28;
/** `OverlapCard`'s own padding. */
const CARD_INSIDE = 16;
/** Between the bedroom chips when they share one row. */
const ROW_GAP = 6;

interface ProjectListHeaderProps {
  filters: ProjectFilters;
  onChange: (change: { q?: string; stage?: string; bhk?: string }) => void;
  onPickCity: () => void;
}

/** The top of the all-projects list: the city, the search words, stage and bedrooms. */
export function ProjectListHeader({ filters, onChange, onPickCity }: ProjectListHeaderProps) {
  const insets = useSafeAreaInsets();
  const [words, setWords] = useState(filters.q);
  const [shownWords, setShownWords] = useState(filters.q);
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
  const change = (next: { stage?: string; bhk?: string }) => onChange(withWords(words, next));
  const pickCity = () => {
    change({});
    onPickCity();
  };

  return (
    <View>
      <ScreenHeader
        tone="properties"
        leading="back"
        title="New projects"
        subtitle="Unit types, prices and RERA details."
        overlap={LIFT}
        right={<CityButton name={filters.city || 'All cities'} onPress={pickCity} />}
      >
        <SearchPill
          value={words}
          onChangeText={type}
          onSubmit={(q) => onChange({ q: q || undefined })}
          placeholder="Project, locality or builder"
          maxLength={MAX_PROJECT_SEARCH}
        />
      </ScreenHeader>
      <View style={{ paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right }}>
        <OverlapCard lift={LIFT}>
          <Choices
            label="Stage"
            choices={STAGES}
            selected={filters.stage}
            onChoose={(stage) => change({ stage: stage || undefined })}
            isScrolling
          />
          <View style={styles.next}>
            <Choices
              label="Bedrooms"
              choices={BEDROOMS}
              selected={filters.bedrooms}
              onChoose={(bhk) => change({ bhk: bhk || undefined })}
            />
          </View>
        </OverlapCard>
      </View>
    </View>
  );
}

/** One question with one answer. `isScrolling` keeps long words on one line that runs off the card. */
function Choices({
  label,
  choices,
  selected,
  onChoose,
  isScrolling = false,
}: {
  label: string;
  choices: readonly { value: string; label: string }[];
  selected: string;
  onChoose: (value: string) => void;
  isScrolling?: boolean;
}) {
  const c = useColors();
  const { width, fontScale } = useWindowDimensions();
  const oneRow = choices.length * minTouch + (choices.length - 1) * ROW_GAP;
  const isEqual =
    !isScrolling && fontScale <= stackFromScale && width - 2 * (pageEdge + CARD_INSIDE) >= oneRow;
  const chips = choices.map((choice) => (
    <Chip
      key={choice.value}
      isEqual={isEqual}
      role="radio"
      label={choice.label}
      accessibilityLabel={`${label}: ${choice.label}`}
      isSelected={selected === choice.value}
      onPress={() => onChoose(choice.value)}
    />
  ));
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label}>
      <Text style={[textStyles.labelSmall, styles.label, { color: c.ink }]}>{label}</Text>
      {isScrolling ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.scroll}
          contentContainerStyle={styles.scrolled}
        >
          {chips}
        </ScrollView>
      ) : (
        <View style={[styles.wrapped, isEqual && styles.oneRow]}>{chips}</View>
      )}
    </View>
  );
}

function CityButton({ name, onPress }: { name: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Location, ${name}`}
      accessibilityHint="Choose another city"
      style={({ pressed }) => [
        styles.place,
        { backgroundColor: c.overPhoto },
        pressed && styles.pressed,
      ]}
    >
      <Icon name="pin" size={20} color={c.ink} />
      <Text style={[textStyles.rowTitle, styles.placeName, { color: c.ink }]}>{name}</Text>
      <Icon name="chevronDown" size={16} color={c.ink} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  next: { marginTop: 14 },
  label: { marginBottom: 8 },
  // To the card's edge, so a chip that runs off shows there is more.
  scroll: { marginHorizontal: -16 },
  scrolled: { gap: 10, paddingHorizontal: 16 },
  wrapped: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  oneRow: { flexWrap: 'nowrap', gap: ROW_GAP },
  place: {
    flexShrink: 1,
    minHeight: minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  placeName: { flexShrink: 1 },
  pressed: { opacity: 0.75 },
});
