import { StyleSheet, Text, View } from 'react-native';
import { rolePatch } from '@buybuild/utils/listing-form/post-basics';
import { MANDATE_OPTIONS, ROLE_OPTIONS, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { Icon } from '@/features/ui/Icon';
import { RadioRow } from '@/features/ui/RadioRow';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { explainerParts } from './editFlow';
import { ChoiceGroup, FieldError, type FieldsProps } from './fields';
import { Block, SubLegend, TipCard } from './parts';
import { ReferralField } from './ReferralField';
import { labelOf } from './rowValues';
import type { ReferralCode } from './useReferralCode';

const MANDATES: Record<Exclude<OwnerListingDraft['agentMandate'], ''>, { label: string; detail: string }> = {
  authorized_agent: { label: 'Authorised by the owner', detail: 'Other agents may list it too' },
  exclusive_agent: { label: 'Only I can list it', detail: 'The owner has given it to me alone' },
};

/** An agent's or builder's first cards: who is posting, on what mandate, and that our team checks first. */
export function WhoCard({ draft, errors, update, referral }: FieldsProps & { referral: ReferralCode }) {
  // An owner is not asked for a code: one typed before would otherwise look kept on the owner's draft.
  const changeRole = (role: OwnerListingDraft['role']) =>
    update({ ...rolePatch(role), ...(role === 'owner' && !draft.serverId ? { referralCode: '' } : {}) });
  return (
    <>
      <Block>
        <ChoiceGroup legend="I am the" isSegmented options={ROLE_OPTIONS} value={draft.role} onChange={changeRole} error={errors.role} />
        {draft.role === 'agent' ? (
          <View>
            <SubLegend>How are you listing it?</SubLegend>
            <View accessibilityRole="radiogroup" accessibilityLabel="How are you listing it?" style={styles.mandates}>
              {MANDATE_OPTIONS.map(({ value }) => (
                <RadioRow key={value} {...MANDATES[value]} isSelected={draft.agentMandate === value} onSelect={() => update({ agentMandate: value })} />
              ))}
            </View>
            <FieldError message={errors.agentMandate} />
          </View>
        ) : null}
        <ReferralField draft={draft} errors={errors} update={update} referral={referral} />
      </Block>
      <TipCard icon="clock" title="Our team looks at it first">
        Posts from agents and builders go live once we approve them, usually within a working day.
      </TipCard>
    </>
  );
}

/** Who is posting and rent or sale, read-only: they cannot change once a listing is posted. */
export function LockedCard({ draft, want }: Pick<FieldsProps, 'draft'> & { want: string }) {
  const c = useColors();
  const role = labelOf(ROLE_OPTIONS, draft.role) || draft.role;
  const mandate = labelOf(MANDATE_OPTIONS, draft.agentMandate);
  const who = mandate ? `${role}, ${mandate}` : role;
  const why = 'These two cannot change now. To change them, post a new listing.';
  return (
    <View
      accessible
      accessibilityLabel={`Fixed once posted. You are the: ${who}. You want to: ${want}. ${why}`}
      style={[styles.locked, { backgroundColor: c.page }]}
    >
      <View style={styles.lockedTitle}>
        <View style={styles.grow}>
          <SectionTitle title="Fixed once posted" variant="heading" />
        </View>
        <Icon name="lock" size={20} color={c.ink} />
      </View>
      <View style={styles.answers}>
        {[
          { label: 'You are the', value: role, note: mandate },
          { label: 'You want to', value: want, note: '' },
        ].map((answer) => (
          <View key={answer.label} style={[styles.answer, { backgroundColor: c.raised }]}>
            <Text style={[textStyles.caption, { color: c.muted }]}>{answer.label}</Text>
            <Text style={[textStyles.rowTitle, { color: c.ink }]}>{answer.value}</Text>
            {answer.note ? <Text style={[textStyles.caption, { color: c.ink }]}>{answer.note}</Text> : null}
          </View>
        ))}
      </View>
      <Text style={[textStyles.caption, { color: c.muted }]}>{why}</Text>
    </View>
  );
}

/** What editing does to a listing that is up, said where the owner starts. */
export function Explainer({ text }: { text: string }) {
  const { title, body, saved } = explainerParts(text);
  return (
    <TipCard icon="eye" title={title}>
      {[body, saved].filter(Boolean).join(' ')}
    </TipCard>
  );
}

const styles = StyleSheet.create({
  // The rows carry half of the gap themselves.
  mandates: { marginTop: 4 },
  locked: { padding: 14, gap: 12, borderRadius: radius.card, borderCurve: 'continuous' },
  grow: { flex: 1 },
  lockedTitle: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  answers: { flexDirection: 'row', gap: 10 },
  answer: { flex: 1, gap: 2, padding: 12, borderRadius: radius.control, borderCurve: 'continuous' },
});
