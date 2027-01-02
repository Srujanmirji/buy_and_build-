import type { ReactNode } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import { SEARCH_AMENITY_KEYS } from '@buybuild/utils/listing-form/amenities';
import { FACING_OPTIONS, TENANT_OPTIONS } from '@buybuild/utils/listing-form/post-property';
import { Chip } from '@/features/ui/Chip';
import { Icon } from '@/features/ui/Icon';
import { ToggleRow } from '@/features/ui/ToggleRow';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { ChoiceBoxes } from './ChoiceBoxes';
import type { ListingPurpose } from './estate.client';
import {
  AGES,
  AREA_STOPS,
  AVAILABLE,
  BATHROOMS,
  FLOOR_STOPS,
  MAX_AMENITIES,
  OWNERSHIPS,
  PARKING,
  POSSESSIONS,
  SHARING,
  TRANSACTIONS,
  amenityLabel,
  areaWords,
  floorWords,
} from './filterChoices';
import { IconTiles } from './post/steps/pricing/IconTiles';
import { RangeFields } from './RangeFields';
import { offeredFilters, toggled, type SearchFilters } from './searchFilters';

export type SetFilter = <K extends keyof SearchFilters>(key: K, value: SearchFilters[K]) => void;

const TENANT_ICONS = {
  family: 'family',
  bachelor_men: 'user',
  bachelor_women: 'user',
  company: 'briefcase',
} as const;

/** The compass rows: north at the top. */
const facingRow = (...directions: string[]) =>
  directions.flatMap((direction) =>
    FACING_OPTIONS.filter((option) => option.value === direction).map(({ value, label }) => ({
      id: value,
      label,
    })),
  );
const NORTH = facingRow('north_west', 'north', 'north_east');
const WEST = facingRow('west');
const EAST = facingRow('east');
const SOUTH = facingRow('south_west', 'south', 'south_east');

/** The second page of Filters: only what fits the kind of property being searched. */
export function MoreFilters({
  purpose,
  draft,
  set,
}: {
  purpose: ListingPurpose;
  draft: SearchFilters;
  set: SetFilter;
}) {
  const c = useColors();
  const offered = offeredFilters(purpose, draft);
  /** One answer of a few boxes; pressing the chosen one takes it away. */
  const oneOf = <K extends 'bathrooms' | 'parking' | 'possession' | 'transaction' | 'available'>(
    key: K,
    question: string,
    options: readonly { id: SearchFilters[K]; label: string }[],
    height = 52,
  ) => (
    <ChoiceBoxes
      question={question}
      role="checkbox"
      height={height}
      textStyle={height > 52 ? textStyles.heading : textStyles.labelSmall}
      options={options}
      isOn={(id) => draft[key] === id}
      onPress={(id) => set(key, (draft[key] === id ? '' : id) as SearchFilters[K])}
    />
  );
  const facing = (options: typeof NORTH) => (
    <ChoiceBoxes
      question="Facing"
      role="checkbox"
      height={60}
      textStyle={textStyles.labelSmall}
      options={options}
      isOn={(id) => draft.facing.includes(id)}
      onPress={(id) => set('facing', toggled(draft.facing, id))}
    />
  );

  const age = (
    <Section key="age" title="Age of property">
      <View style={styles.chips}>
        {AGES.map((option) => (
          <Chip
            key={option.id}
            role="checkbox"
            label={option.label}
            isSelected={draft.age === option.id}
            onPress={() => set('age', draft.age === option.id ? '' : option.id)}
          />
        ))}
      </View>
    </Section>
  );
  const floor = (
    <Section key="floor" title="Floor">
      <RangeFields
        question="Floor"
        names={['From', 'To']}
        unset={['Any', 'Any']}
        stops={FLOOR_STOPS}
        words={floorWords}
        low={draft.minFloor}
        high={draft.maxFloor}
        onLow={(value) => set('minFloor', value)}
        onHigh={(value) => set('maxFloor', value)}
      />
    </Section>
  );

  const keys = SEARCH_AMENITY_KEYS[offered.kind];
  const picked = draft.amenities.filter((key) => keys.includes(key));
  const isFull = picked.length >= MAX_AMENITIES;
  const pick = (key: string) => {
    if (isFull && !picked.includes(key)) {
      AccessibilityInfo.announceForAccessibility(`You can pick up to ${MAX_AMENITIES}`);
      return;
    }
    set('amenities', toggled(picked, key));
  };

  /** Any of a few chips. */
  const anyOf = <K extends 'sharing' | 'ownership'>(
    key: K,
    question: string,
    options: readonly { id: SearchFilters[K][number]; label: string }[],
  ) => {
    const chosen: readonly string[] = draft[key];
    return (
      <View style={styles.chips}>
        {options.map(({ id, label }) => (
          <Chip
            key={id}
            role="checkbox"
            label={label}
            accessibilityLabel={`${question}: ${label}`}
            isSelected={chosen.includes(id)}
            onPress={() => set(key, toggled<string>(chosen, id) as SearchFilters[K])}
          />
        ))}
      </View>
    );
  };
  const noun = offered.kind === 'home' || offered.kind === 'pg' ? 'homes' : 'listings';

  return (
    <>
      {offered.hasSharing ? (
        <Section title="Room sharing">{anyOf('sharing', 'Room sharing', SHARING)}</Section>
      ) : null}
      {offered.hasRera ? (
        <Section title="RERA">
          <View style={[styles.card, { backgroundColor: c.page }]}>
            <ToggleRow
              label="RERA approved or registered"
              isOn={draft.isReraOnly}
              onChange={(isOn) => set('isReraOnly', isOn)}
            />
          </View>
        </Section>
      ) : null}
      {offered.hasTenantRules ? (
        <>
          <Section title="Open to">
            <IconTiles
              legend="Open to"
              options={TENANT_OPTIONS}
              icons={TENANT_ICONS}
              values={draft.tenant ? [draft.tenant] : []}
              // The search takes one, so a second tap moves the choice.
              onChange={(values) =>
                set('tenant', values.find((value) => value !== draft.tenant) ?? '')
              }
              columns={2}
              height={112}
            />
          </Section>
          <Section title="House rules">
            <View style={[styles.card, { backgroundColor: c.page }]}>
              <ToggleRow
                label="Pets allowed"
                isOn={draft.hasPets}
                onChange={(isOn) => set('hasPets', isOn)}
              />
              <View style={[styles.divided, { borderColor: c.line }]}>
                <ToggleRow
                  label="Non-veg OK"
                  isOn={draft.isNonVegOk}
                  onChange={(isOn) => set('isNonVegOk', isOn)}
                />
              </View>
            </View>
          </Section>
          <Section title="Available from">
            {oneOf('available', 'Available from', AVAILABLE)}
          </Section>
        </>
      ) : null}

      {offered.isMeasured ? (
        <Section title="Area">
          <RangeFields
            question="Area"
            names={['Min', 'Max']}
            unset={['No min', 'No max']}
            stops={AREA_STOPS}
            words={areaWords}
            low={draft.minArea}
            high={draft.maxArea}
            onLow={(value) => set('minArea', value)}
            onHigh={(value) => set('maxArea', value)}
          />
        </Section>
      ) : null}

      {offered.isHome ? (
        <Section title="Bathrooms">{oneOf('bathrooms', 'Bathrooms', BATHROOMS, 60)}</Section>
      ) : null}
      {offered.hasPossession ? (
        <Section title="Possession">{oneOf('possession', 'Possession', POSSESSIONS)}</Section>
      ) : null}
      {offered.hasResale ? (
        <Section title="New or resale">
          {oneOf('transaction', 'New or resale', TRANSACTIONS)}
        </Section>
      ) : null}
      {offered.hasOwnership ? (
        <Section title="Ownership">{anyOf('ownership', 'Ownership', OWNERSHIPS)}</Section>
      ) : null}
      {offered.isHome ? (purpose === 'rent' ? [floor, age] : [age, floor]) : null}

      {offered.isMeasured ? (
        <Section title="Facing">
          <View style={[styles.compass, { backgroundColor: c.page }]}>
            {facing(NORTH)}
            <View style={styles.middle}>
              <View style={styles.cell}>{facing(WEST)}</View>
              <View
                style={[styles.cell, styles.rose]}
                importantForAccessibility="no-hide-descendants"
                accessibilityElementsHidden
              >
                <View style={[styles.hub, { backgroundColor: c.tint }]}>
                  <Icon name="home" size={28} color={c.ink} />
                </View>
              </View>
              <View style={styles.cell}>{facing(EAST)}</View>
            </View>
            {facing(SOUTH)}
          </View>
        </Section>
      ) : null}

      {offered.hasParking ? (
        <Section title="Parking">{oneOf('parking', 'Parking', PARKING)}</Section>
      ) : null}

      <Section title="Amenities">
        <Text
          style={[textStyles.note, styles.note, { color: c.muted }]}
          accessibilityLiveRegion="polite"
        >
          {isFull
            ? `${MAX_AMENITIES} picked, the most one search takes. Untick one to pick another.`
            : `Shows ${noun} that have ${draft.isAnyAmenity && picked.length > 1 ? 'any one' : 'all'} of the ones you pick.`}
        </Text>
        <View style={styles.chips}>
          {keys.map((key) => (
            <Chip
              key={key}
              role="checkbox"
              label={amenityLabel(key)}
              isSelected={picked.includes(key)}
              onPress={() => pick(key)}
            />
          ))}
        </View>
        {picked.length > 1 ? (
          <View style={[styles.card, styles.match, { backgroundColor: c.page }]}>
            <ToggleRow
              label="Any one of them is enough"
              isOn={draft.isAnyAmenity}
              onChange={(isOn) => set('isAnyAmenity', isOn)}
            />
          </View>
        ) : null}
      </Section>
    </>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  const c = useColors();
  return (
    <View>
      <Text
        style={[textStyles.heading, styles.sectionTitle, { color: c.ink }]}
        accessibilityRole="header"
      >
        {title}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  sectionTitle: { marginBottom: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: {
    paddingHorizontal: 14,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  divided: { borderTopWidth: 1 },
  compass: { padding: 8, gap: 8, borderRadius: radius.card, borderCurve: 'continuous' },
  middle: { flexDirection: 'row', gap: 8 },
  cell: { flex: 1 },
  rose: { alignItems: 'center', justifyContent: 'center' },
  hub: {
    width: 64,
    height: 64,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  match: { marginTop: 10 },
  note: { marginTop: -6, marginBottom: 10 },
});
