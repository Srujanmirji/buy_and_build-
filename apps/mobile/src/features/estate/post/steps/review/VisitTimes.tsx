import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import { phoneText, timeText } from '@buybuild/utils/listing-form/post-inputs';
import {
  SHOWN_BY_OPTIONS,
  VISIT_DAY_OPTIONS,
  asksShowing,
} from '@buybuild/utils/listing-form/post-review';
import { TextLink } from '@/features/ui/TextLink';
import { ToggleRow } from '@/features/ui/ToggleRow';
import {
  ChoiceGroup,
  Field,
  FieldError,
  ReadField,
  fieldStyles,
  type FieldsProps,
} from '../../fields';
import { Block, Ruled, Section } from '../../parts';
import { labelOf } from '../../rowValues';
import { SheetRow } from '../../SheetRow';

// iOS's number pad has no ":", and nor has Gboard's numeric one: `timeText` reads 1830 and 18.30 too.
const TIME_KEYBOARD = Platform.select({
  ios: 'numbers-and-punctuation',
  default: 'numeric',
} as const);

const NO_VISIT_TIMES = { visitDays: '', visitAllDay: true, visitFrom: '', visitTo: '' } as const;

/** When buyers may come, who opens the door, and a second number. All optional. */
export function VisitTimes(fields: FieldsProps) {
  const { draft, errors, update } = fields;
  const hasDays = draft.visitDays !== '';
  // Optional, so a second tap on the chosen days takes them back. With times typed, the link does it instead.
  const pickDays = (visitDays: typeof draft.visitDays) => {
    if (visitDays !== draft.visitDays) return update({ visitDays });
    if (!draft.visitAllDay) return;
    update(NO_VISIT_TIMES);
    AccessibilityInfo.announceForAccessibility('Visit times cleared');
  };
  return (
    <Section title="When can people visit?">
      <Block>
        <ChoiceGroup
          legend="Days"
          options={VISIT_DAY_OPTIONS}
          value={draft.visitDays}
          onChange={pickDays}
          error={errors.visitDays}
        />
        {hasDays ? (
          <Ruled>
            <ToggleRow
              label="Any time of day"
              detail="Turn on if you are always free"
              isOn={draft.visitAllDay}
              onChange={(visitAllDay) => update({ visitAllDay })}
            />
          </Ruled>
        ) : null}
        {hasDays && !draft.visitAllDay ? <Times {...fields} /> : null}
        {asksShowing(draft) ? (
          <Ruled>
            <SheetRow
              icon="key"
              title="Who will show it"
              value={labelOf(SHOWN_BY_OPTIONS, draft.shownBy)}
              error={errors.shownBy}
            >
              <ChoiceGroup
                legend="Who will show it?"
                isLegendHidden
                options={SHOWN_BY_OPTIONS}
                value={draft.shownBy}
                onChange={(shownBy) => update({ shownBy })}
                error={errors.shownBy}
              />
            </SheetRow>
            <SheetRow
              icon="phone"
              title="Second contact number"
              value={
                draft.secondaryPhone ||
                'Not added. Buyers get it only when they unlock your contact'
              }
              error={errors.secondaryPhone}
            >
              <Field
                label="Second contact number"
                prefix="+91"
                value={draft.secondaryPhone}
                onChangeText={(text) => update({ secondaryPhone: phoneText(text) })}
                keyboardType="phone-pad"
                autoComplete="off"
                hint="Buyers get it only when they unlock your contact, with your main number. It is never shown on the listing."
                error={errors.secondaryPhone}
              />
            </SheetRow>
          </Ruled>
        ) : (
          <FieldError message={errors.shownBy ?? errors.secondaryPhone} />
        )}
      </Block>
    </Section>
  );
}

function Times({ draft, errors, update }: FieldsProps) {
  return (
    <View style={styles.times}>
      <View style={fieldStyles.row}>
        <View style={fieldStyles.half}>
          <ReadField
            label="From"
            value={draft.visitFrom}
            read={timeText}
            onChangeText={(visitFrom) => update({ visitFrom })}
            placeholder="10:00"
            hint="24-hour time. 1000 works too."
            keyboardType={TIME_KEYBOARD}
            error={errors.visitFrom}
          />
        </View>
        <View style={fieldStyles.half}>
          <ReadField
            label="To"
            value={draft.visitTo}
            read={timeText}
            onChangeText={(visitTo) => update({ visitTo })}
            placeholder="18:00"
            hint="24-hour time. 1800 works too."
            keyboardType={TIME_KEYBOARD}
            error={errors.visitTo}
          />
        </View>
      </View>
      <TextLink label="Clear visit times" onPress={() => update(NO_VISIT_TIMES)} />
    </View>
  );
}

const styles = StyleSheet.create({
  times: { gap: 8 },
});
