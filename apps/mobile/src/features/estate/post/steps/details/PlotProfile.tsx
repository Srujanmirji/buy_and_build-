import { Text, View } from 'react-native';
import { CONSTRUCTION_OPTIONS, ELECTRICITY_OPTIONS, SEWAGE_OPTIONS, branchAsks, plotSidesSqft } from '@buybuild/utils/listing-form/post-branches';
import { YES_NO, digits } from '@buybuild/utils/listing-form/post-inputs';
import { useColors } from '@/lib/useColors';
import { textStyles } from '@/lib/theme';
import { CheckGroup, ChoiceGroup, Field, Subhead, fieldStyles, type FieldsProps } from '../../fields';

/**
 * "About the land" (the website's PlotProfile): its sides, what may be built,
 * what is on it, and the connections it has. The sides are in feet whatever
 * unit the area is in.
 */
export function PlotProfile({ draft, errors, update }: FieldsProps) {
  const c = useColors();
  const ask = branchAsks(draft);
  const sidesSqft = plotSidesSqft(draft);

  return (
    <>
      <Subhead>About the land</Subhead>
      <View style={fieldStyles.row}>
        <View style={fieldStyles.half}>
          <Field
            label="Length"
            keyboardType="number-pad"
            value={draft.plotLength}
            onChangeText={(text) => update({ plotLength: digits(text, 6) })}
            suffix="ft"
            error={errors.plotLength}
            isOptional
          />
        </View>
        <View style={fieldStyles.half}>
          <Field
            label="Breadth"
            keyboardType="number-pad"
            value={draft.plotBreadth}
            onChangeText={(text) => update({ plotBreadth: digits(text, 6) })}
            suffix="ft"
            error={errors.plotBreadth}
            isOptional
          />
        </View>
      </View>
      {/* Always mounted, so a screen reader hears the text when it appears. */}
      <Text style={[textStyles.footnote, { color: c.muted }]} accessibilityLiveRegion="polite">
        {sidesSqft === undefined ? '' : `Length × breadth = ${sidesSqft.toLocaleString('en-IN')} sq ft`}
      </Text>
      {ask.floorsAllowed ? (
        <Field
          label="Floors allowed to build"
          keyboardType="number-pad"
          value={draft.floorsAllowed}
          onChangeText={(text) => update({ floorsAllowed: digits(text, 3) })}
          error={errors.floorsAllowed}
          isOptional
        />
      ) : null}
      <ChoiceGroup
        legend="Any construction on it?"
        options={YES_NO}
        value={draft.hasConstruction}
        onChange={(hasConstruction) => update({ hasConstruction })}
        isOptional
      />
      {draft.hasConstruction === 'yes' ? (
        <CheckGroup
          legend="What is built"
          options={CONSTRUCTION_OPTIONS}
          values={draft.constructionTypes}
          onChange={(constructionTypes) => update({ constructionTypes })}
        />
      ) : null}
      <ChoiceGroup
        legend="Electricity"
        options={ELECTRICITY_OPTIONS}
        value={draft.electricityConnection}
        onChange={(electricityConnection) => update({ electricityConnection })}
        isOptional
      />
      <ChoiceGroup legend="Sewage" options={SEWAGE_OPTIONS} value={draft.sewage} onChange={(sewage) => update({ sewage })} isOptional />
    </>
  );
}
