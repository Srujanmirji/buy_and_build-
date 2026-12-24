import { StyleSheet, Text, View } from 'react-native';
import { rolePatch } from '@buybuild/utils/listing-form/post-basics';
import { MANDATE_OPTIONS, ROLE_OPTIONS } from '@buybuild/utils/listing-form/post-property';
import { Icon } from '@/features/ui/Icon';
import { RadioRow } from '@/features/ui/RadioRow';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { explainerParts } from './editFlow';
import { ChoiceGroup, FieldError, type FieldsProps } from './fields';
import { labelOf } from './rowValues';

/** An agent's or builder's first card: who is posting, on what mandate, and that our team checks first. */
export function WhoCard({ draft, errors, update }: FieldsProps) {
  const c = useColors();
  return (
    <View style={styles.who}>
      <ChoiceGroup legend="I am" isSegmented options={ROLE_OPTIONS} value={draft.role} onChange={(role) => update(rolePatch(role))} error={errors.role} />
      {draft.role === 'agent' ? (
        <View style={styles.mandate}>
          <SectionTitle title="How you are listing it" variant="heading" />
          <View accessibilityRole="radiogroup" accessibilityLabel="How you are listing it">
            {MANDATE_OPTIONS.map((option) => (
              <RadioRow
                key={option.value}
                label={option.label}
                isSelected={draft.agentMandate === option.value}
                onSelect={() => update({ agentMandate: option.value })}
              />
            ))}
          </View>
          <FieldError message={errors.agentMandate} />
        </View>
      ) : null}
      <View style={[styles.checked, { backgroundColor: c.propertiesPale }]}>
        <Icon name="clock" size={22} color={c.ink} />
        <Text style={[textStyles.bodySmall, styles.grow, { color: c.ink }]}>
          Listings from agents and builders go live once our team approves them, usually within a working day.
        </Text>
      </View>
    </View>
  );
}

/** Who is posting and rent or sale, read-only: they cannot change once a listing is posted. */
export function LockedCard({ draft, want }: Pick<FieldsProps, 'draft'> & { want: string }) {
  const c = useColors();
  const role = labelOf(ROLE_OPTIONS, draft.role) || draft.role;
  const mandate = labelOf(MANDATE_OPTIONS, draft.agentMandate);
  const who = mandate ? `${role}, ${mandate}` : role;
  return (
    <View
      accessible
      accessibilityLabel={`Fixed once posted. I am: ${who}. You want to: ${want}. These stay as they were when you posted. To change them, post a new listing.`}
    >
      <View style={styles.lockedTitle}>
        <Text style={[textStyles.titleSmall, styles.grow, { color: c.ink }]}>Fixed once posted</Text>
        <Icon name="lock" size={24} color={c.ink} />
      </View>
      <View style={styles.answers}>
        {[
          // The mandate goes under the role: both at the role's size would break mid-word in half a row.
          { label: 'I am', value: role, note: mandate },
          { label: 'You want to', value: want, note: '' },
        ].map((answer) => (
          <View key={answer.label} style={[styles.answer, { backgroundColor: c.raised }]}>
            <Text style={[textStyles.note, { color: c.ink }]}>{answer.label}</Text>
            <Text style={[textStyles.titleSmall, { color: c.ink }]}>{answer.value}</Text>
            {answer.note ? <Text style={[textStyles.bodySmall, { color: c.ink }]}>{answer.note}</Text> : null}
          </View>
        ))}
      </View>
      <Text style={[textStyles.bodySmall, styles.why, { color: c.ink }]}>
        These stay as they were when you posted. To change them, post a new listing.
      </Text>
    </View>
  );
}

/** What editing does to a listing that is up, said where the owner starts. */
export function Explainer({ text }: { text: string }) {
  const c = useColors();
  const { title, body, saved } = explainerParts(text);
  return (
    <View style={styles.explainer}>
      <View style={[styles.eye, { backgroundColor: c.properties }]}>
        <Icon name="eye" size={24} color={c.ink} />
      </View>
      <View style={styles.words}>
        <Text style={[textStyles.heading, { color: c.ink }]}>{title}</Text>
        {body ? <Text style={[textStyles.bodySmall, { color: c.muted }]}>{body}</Text> : null}
        {saved ? <Text style={[textStyles.bodySmall, { color: c.ink }]}>{saved}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  who: { paddingVertical: 2, gap: 20 },
  mandate: { gap: 6 },
  checked: { flexDirection: 'row', gap: 12, padding: 14, borderRadius: radius.control, borderCurve: 'continuous' },
  grow: { flex: 1 },
  lockedTitle: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  answers: { flexDirection: 'row', gap: 8 },
  answer: { flex: 1, paddingVertical: 12, paddingHorizontal: 14, borderRadius: radius.control, borderCurve: 'continuous' },
  why: { marginTop: 12 },
  explainer: { flexDirection: 'row', gap: 14, marginTop: 24 },
  eye: { width: 44, height: 44, borderRadius: radius.control, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, gap: 6 },
});
