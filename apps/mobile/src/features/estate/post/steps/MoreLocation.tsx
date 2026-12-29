import { useQuery } from '@tanstack/react-query';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useDebounced } from '@/features/home/useCitySearch';
import { searchProjectPage } from '@/features/projects/projects.client';
import { MAX_PROJECT_SEARCH } from '@/features/projects/projectSearch';
import { Chip } from '@/features/ui/Chip';
import { Icon } from '@/features/ui/Icon';
import { SectionTitle } from '@/features/ui/SectionTitle';
import type { PrivateImage } from '@/lib/images';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { draftWhat } from '../draftCard';
import { Field, Note, fieldStyles, type FieldsProps } from '../fields';
import {
  MIN_PROJECT_SEARCH,
  buyersSee,
  pickedProject,
  projectSuggestions,
  unitLabel,
} from '../moreLocation';
import { Block, TipCard } from '../parts';

const DEBOUNCE_MS = 300;

/** What anybody can see of the place, what only the owner and our team see, then the optional rest. */
export function MoreLocation({ draft, errors, update, cover }: FieldsProps & { /** The listing's own first photo, once it has one. */ cover: PrivateImage | null }) {
  const c = useColors();
  const isPlot = draft.category === 'plot';
  const place = buyersSee(draft);
  const landmark = (
    <Field
      label="Landmark"
      value={draft.landmark}
      onChangeText={(landmark) => update({ landmark })}
      placeholder={isPlot ? 'e.g. Opposite the water tank' : 'e.g. Near Unkal Lake'}
      maxLength={160}
      error={errors.landmark}
    />
  );

  return (
    <>
      {place ? (
        <>
          <View style={styles.title}>
            <SectionTitle title="What buyers will see" />
          </View>
          <View style={[styles.seen, { backgroundColor: c.page }]}>
            {cover?.source ? <Image source={{ uri: cover.source, headers: cover.headers }} style={[styles.photo, { backgroundColor: c.raised }]} accessibilityIgnoresInvertColors /> : null}
            <View style={styles.words} accessible>
              <Text style={[textStyles.rowTitle, { color: c.ink }]}>{draftWhat(draft)}</Text>
              <View style={styles.place}>
                <Icon name="pin" size={18} color={c.ink} />
                <Text style={[textStyles.bodySmall, styles.grow, { color: c.ink }]}>{place}</Text>
              </View>
            </View>
          </View>
        </>
      ) : null}
      <TipCard icon="lock" tone="good" title="Your exact address stays private">
        Buyers see only the area. You share the address when you agree to a visit.
      </TipCard>
      <Block title="Only you and our team see these" isOptional>
        <Field
          label={unitLabel(draft.category)}
          value={draft.unitNoPrivate}
          onChangeText={(unitNoPrivate) => update({ unitNoPrivate })}
          placeholder={isPlot ? 'e.g. 27' : 'e.g. B-404'}
          maxLength={40}
        />
        <Field
          label="Full address"
          value={draft.exactAddressPrivate}
          onChangeText={(exactAddressPrivate) => update({ exactAddressPrivate })}
          multiline
          multilineHeight={80}
          maxLength={300}
          textContentType="fullStreetAddress"
          autoComplete="street-address"
        />
      </Block>
      <Block title="More about the location" isOptional>
        <Project draft={draft} errors={errors} update={update} />
        <View style={fieldStyles.row}>
          <View style={fieldStyles.half}>
            <Field
              label="Sub-locality"
              value={draft.subLocality}
              onChangeText={(subLocality) => update({ subLocality })}
              placeholder="e.g. Shirur Park"
              maxLength={160}
              error={errors.subLocality}
            />
          </View>
          <View style={fieldStyles.half}>
            {isPlot ? (
              landmark
            ) : (
              <Field
                label="Tower or block"
                value={draft.towerName}
                onChangeText={(towerName) => update({ towerName })}
                placeholder="e.g. Tower B"
                maxLength={80}
                error={errors.towerName}
              />
            )}
          </View>
        </View>
        {isPlot ? null : landmark}
        <View style={styles.group}>
          <Field
            label="Directions for visitors"
            value={draft.directions}
            onChangeText={(directions) => update({ directions })}
            placeholder="e.g. Second left after the bus stop, the blue gate."
            multiline
            multilineHeight={80}
            maxLength={500}
            error={errors.directions}
          />
          <Note>Everybody can read this box. Keep your door number for the private part above.</Note>
        </View>
      </Block>
    </>
  );
}

/** The society or project, with published ones in the city offered as they type. A failed search only means none. */
function Project({ draft, errors, update }: FieldsProps) {
  const q = useDebounced(draft.projectName.trim().slice(0, MAX_PROJECT_SEARCH), DEBOUNCE_MS);
  const found = useQuery({
    queryKey: ['projects', 'suggest', draft.city, q],
    queryFn: ({ signal }) =>
      searchProjectPage({ city: draft.city, q, stage: '', bedrooms: '', builder: '' }, 0, signal),
    enabled: draft.city !== '' && q.length >= MIN_PROJECT_SEARCH,
  });
  const suggestions = projectSuggestions(found.data?.items ?? [], draft.projectName);

  return (
    <View style={styles.group}>
      <Field
        label="Society or project"
        value={draft.projectName}
        onChangeText={(projectName) => update({ projectName })}
        placeholder="e.g. Sample Enclave"
        maxLength={160}
        autoCorrect={false}
        error={errors.projectName}
      />
      {suggestions.length > 0 ? (
        <View style={styles.chips} accessibilityLabel={`Projects in ${draft.city}`}>
          {suggestions.map((project) => (
            <Chip
              key={project.projectCode}
              label={project.name}
              isSelected={false}
              onPress={() => update(pickedProject(draft, project))}
            />
          ))}
        </View>
      ) : null}
      <Note>
        {draft.city
          ? `Projects on Buy N Build in ${draft.city} appear as you type. Any other name is fine too.`
          : 'Enter the pincode first to see projects near it.'}
      </Note>
    </View>
  );
}

const styles = StyleSheet.create({
  // With the cards' own gap, the space the design keeps before a section.
  title: { marginTop: 8 },
  seen: { padding: 8, borderRadius: radius.card, borderCurve: 'continuous' },
  photo: { width: '100%', aspectRatio: 2.05, borderRadius: radius.control },
  words: { padding: 6, gap: 4 },
  place: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  grow: { flex: 1 },
  group: { gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
