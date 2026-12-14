import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { phoneText, timeText } from '@buybuild/utils/listing-form/post-inputs';
import {
  HELD_DOC_OPTIONS,
  KHATA_OPTIONS,
  SHOWN_BY_OPTIONS,
  VISIT_DAY_OPTIONS,
  asksKhata,
  asksPapers,
  asksReraApproval,
  asksShowing,
} from '@buybuild/utils/listing-form/post-review';
import { useColors } from '@/lib/useColors';
import { minTouch, textStyles } from '@/lib/theme';
import type { DraftStep } from '../draftFlow';
import { CheckBox, CheckGroup, ChoiceGroup, Field, Note, Subhead, type FieldsProps } from '../fields';

interface ReviewStepProps extends FieldsProps {
  /** Each earlier step with what it said, to check before posting. */
  earlier: readonly { step: DraftStep; title: string; summary: string }[];
  onEdit: (step: DraftStep) => void;
}

const YES_NO = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
] as const;

// iOS's number pad has no ":"; Android's numeric keyboard does.
const TIME_KEYBOARD = Platform.select({ ios: 'numbers-and-punctuation', default: 'numeric' } as const);

/**
 * The last step, as on the website: when buyers may visit, the papers the
 * owner holds, an owner's own choices, then everything said so far with a
 * way back to each part. Every question here is optional; each is asked only
 * where the listing type has it.
 */
export function ReviewStep({ draft, errors, update, earlier, onEdit }: ReviewStepProps) {
  const c = useColors();
  const hasPapers = asksPapers(draft) || asksReraApproval(draft);

  return (
    <>
      <Subhead>Visits</Subhead>
      <ChoiceGroup
        legend="When can people visit?"
        options={VISIT_DAY_OPTIONS}
        value={draft.visitDays}
        onChange={(visitDays) => update({ visitDays })}
        error={errors.visitDays}
        isOptional
      />
      {draft.visitDays !== '' ? (
        <>
          <CheckBox label="Any time of day" checked={draft.visitAllDay} onChange={(visitAllDay) => update({ visitAllDay })} />
          {draft.visitAllDay ? null : (
            <View style={styles.row}>
              <View style={styles.grow}>
                <Field
                  label="From"
                  value={draft.visitFrom}
                  onChangeText={(text) => update({ visitFrom: timeText(text) })}
                  placeholder="10:00"
                  hint="24-hour time."
                  keyboardType={TIME_KEYBOARD}
                  error={errors.visitFrom}
                />
              </View>
              <View style={styles.grow}>
                <Field
                  label="To"
                  value={draft.visitTo}
                  onChangeText={(text) => update({ visitTo: timeText(text) })}
                  placeholder="18:00"
                  hint="24-hour time."
                  keyboardType={TIME_KEYBOARD}
                  error={errors.visitTo}
                />
              </View>
            </View>
          )}
          <TextLink label="Clear visit times" onPress={() => update({ visitDays: '', visitAllDay: true, visitFrom: '', visitTo: '' })} />
        </>
      ) : null}

      {asksShowing(draft) ? (
        <>
          <ChoiceGroup
            legend="Who will show it?"
            options={SHOWN_BY_OPTIONS}
            value={draft.shownBy}
            onChange={(shownBy) => update({ shownBy })}
            error={errors.shownBy}
            isOptional
          />
          <Field
            label="Second contact number"
            isOptional
            prefix="+91"
            value={draft.secondaryPhone}
            onChangeText={(text) => update({ secondaryPhone: phoneText(text) })}
            keyboardType="phone-pad"
            autoComplete="off"
            hint="Buyers get it only when they unlock your contact, with your main number. It is never shown on the listing."
            error={errors.secondaryPhone}
          />
        </>
      ) : null}

      {hasPapers ? (
        <>
          <Subhead>Papers</Subhead>
          <Note>Buyers see this as your own statement. We do not check these documents.</Note>
          {asksPapers(draft) ? (
            <CheckGroup legend="Documents I have" options={HELD_DOC_OPTIONS} values={draft.heldDocs} onChange={(heldDocs) => update({ heldDocs })} />
          ) : null}
          {asksKhata(draft) ? (
            <ChoiceGroup legend="The property's khata" options={KHATA_OPTIONS} value={draft.khata} onChange={(khata) => update({ khata })} isOptional />
          ) : null}
          {asksReraApproval(draft) ? (
            <ChoiceGroup
              legend="Is the layout RERA approved?"
              options={YES_NO}
              value={draft.reraApproved}
              onChange={(reraApproved) => update({ reraApproved })}
              isOptional
            />
          ) : null}
        </>
      ) : null}

      {draft.role === 'owner' ? (
        <>
          <Subhead>Your choices</Subhead>
          <View style={styles.choice}>
            <CheckBox label="I'm listing this only on BuyNBuild" checked={draft.isExclusive} onChange={(isExclusive) => update({ isExclusive })} />
            <Note>Only our team sees this.</Note>
          </View>
          <View style={styles.choice}>
            <CheckBox
              label="Agents may contact me"
              checked={!draft.noBrokerResponses}
              onChange={(checked) => update({ noBrokerResponses: !checked })}
            />
            <Note>Untick to stop agents and builders from getting your number. Buyers see that you prefer no agents.</Note>
          </View>
        </>
      ) : null}

      <Subhead>Check your listing</Subhead>
      <View style={styles.recap}>
        {earlier.map(({ step, title, summary }) => (
          <View key={step} style={[styles.recapRow, { borderBottomColor: c.border }]}>
            <View style={styles.grow}>
              <Text style={[textStyles.headline, { color: c.ink }]}>{title}</Text>
              {/* Not every step reads back as a line (amenities does not): then the title alone. */}
              {summary ? <Text style={[textStyles.footnote, { color: c.muted }]}>{summary}</Text> : null}
            </View>
            <TextLink label="Edit" accessibilityLabel={`Edit ${title}`} onPress={() => onEdit(step)} />
          </View>
        ))}
      </View>
    </>
  );
}

function TextLink({ label, accessibilityLabel = label, onPress }: { label: string; accessibilityLabel?: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel} style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
      <Text style={[textStyles.subheadline, { color: c.actionText }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12 },
  grow: { flex: 1, gap: 2 },
  choice: { gap: 4 },
  recap: { gap: 0 },
  recapRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  link: { minHeight: minTouch, minWidth: minTouch, justifyContent: 'center', alignSelf: 'flex-start' },
  pressed: { opacity: 0.6 },
});
