import { useQuery } from '@tanstack/react-query';
import { StyleSheet, Text, View } from 'react-native';
import { useDebounced } from '@/features/home/useCitySearch';
import { searchProjectPage } from '@/features/projects/projects.client';
import { MAX_PROJECT_SEARCH } from '@/features/projects/projectSearch';
import { Chip } from '@/features/ui/Chip';
import { Icon } from '@/features/ui/Icon';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { Field, fieldStyles, type FieldsProps } from '../fields';
import {
  MIN_PROJECT_SEARCH,
  buyersSee,
  pickedProject,
  projectSuggestions,
  unitLabel,
} from '../moreLocation';
import { Picture } from '../Picture';

const DEBOUNCE_MS = 300;

/** The location step's optional questions: what anybody can see, then what only the owner and our team see. */
export function MoreLocation({ draft, errors, update }: FieldsProps) {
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
    <View style={styles.more}>
      <View style={styles.heading}>
        <SectionTitle title="More about the location" variant="heading" />
        <Text style={[textStyles.bodySmall, { color: c.ink }]}>All of this is optional.</Text>
      </View>
      <View style={[styles.card, { borderColor: c.line, backgroundColor: c.page }]}>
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
          <Text style={[textStyles.note, { color: c.muted }]}>
            Everything in this box is public. Keep your door number for the private part below.
          </Text>
        </View>
      </View>
      <View style={styles.panels}>
        <View style={[styles.buyers, { backgroundColor: c.propertiesPale }]}>
          {place ? (
            <View style={styles.words}>
              <Text style={[textStyles.bodySmall, { color: c.ink }]}>Buyers will see</Text>
              <Text style={[textStyles.titleSmall, { color: c.ink }]}>{place}</Text>
            </View>
          ) : null}
          <Picture name="villaCut" width="100%" style={styles.home} />
        </View>
        <View style={[styles.private, { backgroundColor: c.ink }]}>
          <View style={styles.lead}>
            <View style={[styles.lock, { backgroundColor: c.properties }]}>
              <Icon name="lock" size={26} color={c.ink} />
            </View>
            <View style={styles.leadWords}>
              <Text style={[textStyles.heading, { color: c.onInk }]} accessibilityRole="header">
                Only you and our team see these
              </Text>
              <Text style={[textStyles.bodySmall, { color: c.onInk }]}>
                Buyers see the locality, never the door number or the full address.
              </Text>
            </View>
          </View>
          <View style={[styles.secrets, { backgroundColor: c.page }]}>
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
          </View>
        </View>
      </View>
    </View>
  );
}

/** The society or project, with published ones in the city offered as they type. A failed search only means none. */
function Project({ draft, errors, update }: FieldsProps) {
  const c = useColors();
  const q = useDebounced(draft.projectName.trim().slice(0, MAX_PROJECT_SEARCH), DEBOUNCE_MS);
  const found = useQuery({
    queryKey: ['projects', 'suggest', draft.city, q],
    queryFn: () =>
      searchProjectPage({ city: draft.city, q, stage: '', bedrooms: '', builder: '' }, 0),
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
      <Text style={[textStyles.note, { color: c.muted }]}>
        {draft.city
          ? `Projects on Buy N Build in ${draft.city} appear as you type. Any other name is fine too.`
          : 'Enter the pincode first to see projects near it.'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  more: { marginTop: 36, gap: 14 },
  heading: { gap: 4 },
  card: {
    padding: 16,
    gap: 20,
    borderWidth: 1,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  group: { gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  panels: {
    marginTop: 18,
    overflow: 'hidden',
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  buyers: { minHeight: 262, justifyContent: 'space-between', gap: 8, overflow: 'hidden' },
  words: { padding: 18, paddingBottom: 0, gap: 4 },
  // Runs a little past the panel's corner, as drawn; keeps to the bottom with no words over it.
  home: { width: '100%', marginTop: 'auto', marginLeft: 4, marginBottom: -4 },
  private: { paddingTop: 20, gap: 18 },
  lead: { paddingHorizontal: 18, flexDirection: 'row', gap: 14 },
  lock: {
    width: 48,
    height: 48,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  leadWords: { flex: 1, gap: 4 },
  secrets: {
    margin: 10,
    marginTop: 0,
    padding: 16,
    gap: 18,
    borderRadius: radius.tile,
    borderCurve: 'continuous',
  },
});
