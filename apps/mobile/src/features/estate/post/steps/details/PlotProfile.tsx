import { StyleSheet, Text, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { CONSTRUCTION_OPTIONS, ELECTRICITY_OPTIONS, SEWAGE_OPTIONS, branchAsks, plotSidesSqft } from '@buybuild/utils/listing-form/post-branches';
import { YES_NO, digits } from '@buybuild/utils/listing-form/post-inputs';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { CheckGroup, ChoiceGroup, Field, fieldStyles, type FieldsProps } from '../../fields';
import { Block, PalePanel, RowCard, SubLegend } from '../../parts';
import { RowGroup } from '../../SheetRow';
import { AreaField } from './AreaField';
import { CountRow } from './CountRow';
import { Dimension } from './Dimension';
import { AvailableRow, PlotOwnershipRows, Possession, SimilarUnits } from './MoreDetails';

export const PLOT_LIFT = 64;

/**
 * A plot (PostPlot): its area, its sides drawn to be read, what may be built,
 * what is on it and the connections it has. The sides are in feet whatever
 * unit the area is in.
 */
export function PlotProfile(fields: FieldsProps) {
  const { draft, update } = fields;
  return (
    <>
      <OverlapCard lift={PLOT_LIFT}>
        <AreaField label="Plot area" {...fields} />
      </OverlapCard>
      <View style={styles.sections}>
        <Sides {...fields} />
        <Built {...fields} />
        <ChoiceGroup
          legend="Electricity"
          isSegmented
          options={ELECTRICITY_OPTIONS}
          value={draft.electricityConnection}
          onChange={(electricityConnection) => update({ electricityConnection })}
          isOptional
        />
        <ChoiceGroup legend="Sewage" isSegmented options={SEWAGE_OPTIONS} value={draft.sewage} onChange={(sewage) => update({ sewage })} isOptional />
        <Possession {...fields} />
        <RowGroup title="Status">
          <PlotOwnershipRows {...fields} />
          <AvailableRow {...fields} hasCondition />
        </RowGroup>
        <SimilarUnits {...fields} />
      </View>
    </>
  );
}

function Sides({ draft, errors, update }: FieldsProps) {
  const side = (label: string, key: 'plotLength' | 'plotBreadth') => (
    <View style={fieldStyles.half}>
      <Field label={label} keyboardType="number-pad" value={draft[key]} onChangeText={(text) => update({ [key]: digits(text, 6) })} suffix="ft" error={errors[key]} />
    </View>
  );
  return (
    <Block title="Length and breadth" isOptional>
      <PalePanel>
        <PlotDrawing draft={draft} />
        <View style={fieldStyles.row}>
          {side('Length', 'plotLength')}
          {side('Breadth', 'plotBreadth')}
        </View>
      </PalePanel>
    </Block>
  );
}

/** Where the drawing's pale grid lines cross the plot. */
const DOWN = ['15%', '30%', '45%', '60%', '75%', '90%'];
const ACROSS = ['22%', '44%', '66%', '88%'];

function PlotDrawing({ draft }: Pick<FieldsProps, 'draft'>) {
  const c = useColors();
  const sqft = plotSidesSqft(draft);
  return (
    <View>
      <View style={styles.top}>
        <Dimension label={draft.plotLength && `${draft.plotLength} ft`} />
      </View>
      <View style={styles.middle}>
        <View style={[styles.plot, { backgroundColor: c.page, borderColor: c.ink }]}>
          <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
            {DOWN.map((x) => (
              <Line key={x} x1={x} y1="0" x2={x} y2="100%" stroke={c.propertiesPale} strokeWidth={1.5} />
            ))}
            {ACROSS.map((y) => (
              <Line key={y} x1="0" y1={y} x2="100%" y2={y} stroke={c.propertiesPale} strokeWidth={1.5} />
            ))}
          </Svg>
          {/* Always mounted, so a screen reader hears the total when it appears. */}
          <Text style={[textStyles.title, sqft !== undefined && styles.total, { color: c.ink, backgroundColor: sqft === undefined ? undefined : c.page }]} accessibilityLiveRegion="polite">
            {sqft === undefined ? '' : `${sqft.toLocaleString('en-IN')} sq ft`}
          </Text>
        </View>
        <View style={styles.side}>
          <Dimension isUpright label={draft.plotBreadth && `${draft.plotBreadth} ft`} />
        </View>
      </View>
    </View>
  );
}

function Built({ draft, errors, update }: FieldsProps) {
  const ask = branchAsks(draft);
  return (
    <>
      {ask.floorsAllowed ? (
        <Block title="What may be built" isOptional>
          <RowCard>
            <CountRow
              isTyped
              label="Floors allowed to build"
              value={draft.floorsAllowed}
              onChange={(floorsAllowed) => update({ floorsAllowed })}
              max={999}
              error={errors.floorsAllowed}
            />
          </RowCard>
        </Block>
      ) : null}
      <ChoiceGroup
        legend="Any construction on it?"
        isSegmented
        options={YES_NO}
        value={draft.hasConstruction}
        onChange={(hasConstruction) => update({ hasConstruction })}
        isOptional
      />
      {draft.hasConstruction === 'yes' ? (
        <View style={styles.built}>
          <SubLegend>What is built</SubLegend>
          <CheckGroup
            legend="What is built"
            isLegendHidden
            options={CONSTRUCTION_OPTIONS}
            values={draft.constructionTypes}
            onChange={(constructionTypes) => update({ constructionTypes })}
          />
        </View>
      ) : null}
    </>
  );
}

/** Room at the drawing's right for the breadth's line. */
const SIDE = 62;

const styles = StyleSheet.create({
  sections: { marginTop: 32, gap: 28 },
  top: { marginRight: SIDE, minHeight: 30 },
  middle: { flexDirection: 'row' },
  plot: { flex: 1, minHeight: 180, borderWidth: 2, borderRadius: radius.badge, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  total: { paddingHorizontal: 10, textAlign: 'center' },
  side: { width: SIDE },
  // Drawn close under the question it follows on from.
  built: { marginTop: -12, gap: 12 },
});
