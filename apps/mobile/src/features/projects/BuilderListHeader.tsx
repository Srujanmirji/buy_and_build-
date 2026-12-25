import { useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CutOut } from '@/features/ui/CutOut';
import { Icon } from '@/features/ui/Icon';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { TextField } from '@/features/ui/TextField';
import { TextLink } from '@/features/ui/TextLink';
import { ToggleRow } from '@/features/ui/ToggleRow';
import { pageEdge, radius, scale, stackFromScale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { MAX_BUILDER_SEARCH, type BuilderFilters } from './builderSearch';
import { withWords } from './projectSearch';

/** The filter card sits this far up into the tint. */
const LIFT = 40;
/** Below this width the name and the city get a row each. */
const NARROW = 360;

interface BuilderListHeaderProps {
  filters: BuilderFilters;
  onChange: (change: { q?: string; city?: string; verified?: string }) => void;
  onPickCity: () => void;
}

/** The top of the builders list: the name, the city and verified builders only. */
export function BuilderListHeader({ filters, onChange, onPickCity }: BuilderListHeaderProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const [words, setWords] = useState(filters.q);
  const [shownWords, setShownWords] = useState(filters.q);
  // Back or a new link changes the search under the field: show its words.
  if (filters.q !== shownWords) {
    setShownWords(filters.q);
    setWords(filters.q);
  }
  const search = () => {
    const q = words.trim();
    if (q !== filters.q) onChange({ q: q || undefined });
  };
  const change = (next: { city?: string; verified?: string }) => onChange(withWords(words, next));
  // Half the card cannot hold a long city name on the narrowest phones.
  const isStacked = fontScale > stackFromScale || width < NARROW;
  const city = filters.city || 'Any city';

  return (
    <View>
      <ScreenHeader
        tone="properties"
        leading="back"
        title="Builders"
        subtitle="Everyone here has a live project."
        overlap={LIFT}
        art={
          <View style={styles.art}>
            <CutOut name="officeCut" height={190 * scale} />
          </View>
        }
      />
      <View style={{ paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right }}>
        <OverlapCard lift={LIFT}>
          <View style={isStacked ? styles.stacked : styles.fields}>
            <View style={!isStacked && styles.field}>
              <TextField
                label="Builder name"
                value={words}
                onChangeText={(next) => {
                  setWords(next);
                  // Emptied, the field must not leave the list narrowed by words nobody can see.
                  if (next === '' && filters.q !== '') onChange({ q: undefined });
                }}
                placeholder="Any builder"
                maxLength={MAX_BUILDER_SEARCH}
                returnKeyType="search"
                autoCorrect={false}
                onSubmitEditing={search}
                onBlur={search}
              />
            </View>
            <View style={[styles.cityField, !isStacked && styles.field]}>
              <Text style={[textStyles.labelSmall, { color: c.ink }]}>City</Text>
              <Pressable
                onPress={() => {
                  search();
                  onPickCity();
                }}
                accessibilityRole="button"
                accessibilityLabel={`City, ${city}`}
                accessibilityHint="Choose a city"
                style={({ pressed }) => [
                  styles.city,
                  { borderColor: c.controlLine },
                  pressed && styles.pressed,
                ]}
              >
                {/* A long name is set smaller rather than broken in the middle. */}
                <Text
                  style={[textStyles.label, styles.cityName, { color: c.ink }]}
                  numberOfLines={isStacked ? undefined : 1}
                  adjustsFontSizeToFit={!isStacked}
                  minimumFontScale={0.7}
                >
                  {city}
                </Text>
                <Icon name="chevronDown" size={18} color={c.ink} />
              </Pressable>
            </View>
          </View>
          {filters.city ? (
            <TextLink label="Show any city" onPress={() => change({ city: undefined })} />
          ) : null}
          <ToggleRow
            label="Verified builders only"
            isOn={filters.isVerifiedOnly}
            onChange={(isOn) => change({ verified: isOn ? 'true' : undefined })}
          />
        </OverlapCard>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  art: { marginTop: -40, marginRight: 8 },
  fields: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  stacked: { gap: 14 },
  field: { flex: 1 },
  cityField: { gap: 8 },
  city: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderWidth: 1.5,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  cityName: { flex: 1 },
  pressed: { opacity: 0.75 },
});
