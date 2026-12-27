import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { SearchPill } from '@/features/ui/SearchPill';
import { Sheet } from '@/features/ui/Sheet';
import { minTouch, pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { AREAS_MAX, areaGroups, noAreaWords, toggleArea } from './areaFilter';
import { tradeNoun } from './providerDisplay';
import type { DirectoryArea } from './useDirectoryArea';
import { useDistrictAreas, useProviderCount } from './useProviders';

interface FilterProps {
  area: DirectoryArea;
  trade: string | null;
  q?: string;
}

/**
 * Narrows a list of businesses to neighbourhoods of the district: the pill in
 * the row under the header, and the sheet. Nothing is drawn without a district.
 */
export function NeighbourhoodFilter({ area, trade, q = '' }: FilterProps) {
  const c = useColors();
  const [isOpen, setOpen] = useState(false);
  // A draft until "Show", so Close really cancels.
  const [draft, setDraft] = useState<string[]>([]);
  const [words, setWords] = useState('');
  const areas = useDistrictAreas(area.city, area.latitude, area.longitude, isOpen);
  const count = useProviderCount({ trade, city: area.city, areas: draft, q }, isOpen);
  if (area.city === null) return null;

  const open = () => {
    setDraft(area.areas);
    setWords('');
    setOpen(true);
  };
  const show = () => {
    area.setAreas(draft);
    setOpen(false);
  };
  const { chosen, others } = areaGroups(areas.data ?? [], draft, words);
  const rows = (names: string[]) =>
    names.map((name, index) => (
      <AreaRow
        key={name}
        name={name}
        isOn={draft.includes(name)}
        isFirst={index === 0}
        onPress={() => setDraft(toggleArea(draft, name))}
      />
    ));
  const nearest = area.latitude !== null && area.longitude !== null;

  return (
    <>
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={
          area.areas.length === 0 ? 'Neighbourhoods' : `Neighbourhoods: ${area.areas.join(', ')}`
        }
        style={({ pressed }) => [
          styles.pill,
          {
            backgroundColor: area.areas.length === 0 ? c.page : c.tint,
            borderColor: area.areas.length === 0 ? c.controlLine : c.accent,
          },
          pressed && styles.pressed,
        ]}
      >
        <Icon name="filter" size={18} color={c.ink} />
        <Text style={[textStyles.labelSmall, { color: c.ink }]}>
          {area.areas.length === 0 ? 'Areas' : `Areas: ${area.areas.length}`}
        </Text>
      </Pressable>
      <Sheet
        isVisible={isOpen}
        title="Neighbourhoods"
        onClose={() => setOpen(false)}
        footer={
          <View style={styles.foot}>
            <Button
              label="Clear"
              variant="secondary"
              disabled={draft.length === 0}
              onPress={() => setDraft([])}
            />
            <View style={styles.show}>
              <Button
                label={
                  count.data === undefined
                    ? 'Show results'
                    : `Show ${count.data} ${tradeNoun(trade, count.data)}`
                }
                onPress={show}
              />
            </View>
          </View>
        }
      >
        <Text style={[textStyles.bodySmall, { color: c.muted }]}>
          {area.city} district{nearest ? ', nearest to your pincode first' : ''}
        </Text>
        <SearchPill value={words} onChangeText={setWords} placeholder="Search areas" />
        {draft.length >= AREAS_MAX ? (
          <Text style={[textStyles.note, { color: c.ink }]} accessibilityRole="alert">
            You have chosen {AREAS_MAX}, the most at once.
          </Text>
        ) : null}
        {chosen.length > 0 ? (
          <View style={[styles.group, { backgroundColor: c.tint }]}>{rows(chosen)}</View>
        ) : null}
        {areas.data ? (
          others.length > 0 ? (
            <View style={[styles.group, { backgroundColor: c.page }]}>{rows(others)}</View>
          ) : words.trim() !== '' ? (
            <Text style={[textStyles.body, { color: c.muted }]} accessibilityLiveRegion="polite">
              {noAreaWords(words, areas.data.length)}
            </Text>
          ) : areas.data.length === 0 ? (
            <Text style={[textStyles.body, { color: c.muted }]}>
              No areas are listed for {area.city} district yet.
            </Text>
          ) : null
        ) : areas.isError ? (
          <View style={styles.failed}>
            <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert">
              {areas.error.message}
            </Text>
            <Button label="Try again" variant="secondary" onPress={() => void areas.refetch()} />
          </View>
        ) : (
          <LoadingSkeleton label="Loading areas" variant="row" count={3} />
        )}
      </Sheet>
    </>
  );
}

/** One area: the box on the left, as drawn, and the whole row is the target. */
function AreaRow({
  name,
  isOn,
  isFirst,
  onPress,
}: {
  name: string;
  isOn: boolean;
  isFirst: boolean;
  onPress: () => void;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityLabel={name}
      accessibilityState={{ checked: isOn }}
      style={({ pressed }) => [
        styles.row,
        !isFirst && [styles.divided, { borderColor: c.line }],
        pressed && styles.pressed,
      ]}
    >
      <View
        style={[
          styles.box,
          {
            borderColor: isOn ? c.action : c.controlLine,
            backgroundColor: isOn ? c.action : c.page,
          },
        ]}
      >
        {isOn ? <Icon name="check" size={18} color={c.onAction} /> : null}
      </View>
      <Text style={[textStyles.label, styles.name, { color: c.ink }]}>{name}</Text>
    </Pressable>
  );
}

/** Nothing in the chosen neighbourhoods: the way back to the whole district. */
export function NoneInAreas({ area, trade }: Pick<FilterProps, 'area' | 'trade'>) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.none,
        { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right },
      ]}
    >
      <Text
        style={[textStyles.titleSmall, { color: c.ink }]}
        accessibilityRole="header"
        accessibilityLiveRegion="polite"
      >
        No {tradeNoun(trade, 0)} in the neighbourhoods you chose
      </Text>
      <Button label={`Show all of ${area.city} district`} onPress={() => area.setAreas([])} />
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    minHeight: minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1.5,
    borderRadius: radius.pill,
  },
  foot: { flexDirection: 'row', gap: 8 },
  show: { flex: 1 },
  group: { paddingHorizontal: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  divided: { borderTopWidth: 1 },
  box: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderRadius: radius.checkbox,
    borderCurve: 'continuous',
  },
  name: { flex: 1 },
  failed: { gap: 12 },
  none: { paddingTop: 24, gap: 14 },
  pressed: { opacity: 0.75 },
});
