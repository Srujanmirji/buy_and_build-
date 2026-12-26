import { StyleSheet, Text, View } from 'react-native';
import { CONSTRUCTION_OPTIONS, ELECTRICITY_OPTIONS, SEWAGE_OPTIONS, branchAsks, plotSidesSqft } from '@buybuild/utils/listing-form/post-branches';
import { YES_NO } from '@buybuild/utils/listing-form/post-inputs';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { CheckGroup, ChoiceGroup, Field, fieldStyles, type FieldsProps } from '../../fields';
import { Block } from '../../parts';
import { named } from '../../rowValues';
import { AreaField, UnitField } from './AreaField';
import { CountRow } from './CountRow';
import { MoveInCard, Ownership, SimilarUnits } from './MoreDetails';
import { sidePatch, sidesLine } from './plotSides';

const CONSTRUCTION = named(CONSTRUCTION_OPTIONS, { rooms: 'Room' });
const ALL_UNITS = 8;

/**
 * A plot (PostPlot): its sides drawn to be read, its area, what may be built,
 * what is on it and the connections it has. The sides are in feet whatever
 * unit the area is in.
 */
export function PlotProfile(fields: FieldsProps) {
  const { draft, update } = fields;
  return (
    <>
      <Block>
        <Sides {...fields} />
        <AreaField label="Plot area" hint={sidesLine(draft) || undefined} {...fields} />
      </Block>
      <Block>
        <UnitField legend="Show the area in" count={ALL_UNITS} {...fields} />
      </Block>
      <Built {...fields} />
      <Block title="Power and drains">
        <ChoiceGroup
          legend="Electricity"
          options={ELECTRICITY_OPTIONS}
          value={draft.electricityConnection}
          onChange={(electricityConnection) => update({ electricityConnection })}
        />
        <ChoiceGroup legend="Drainage" options={SEWAGE_OPTIONS} value={draft.sewage} onChange={(sewage) => update({ sewage })} />
      </Block>
      {draft.purpose === 'sale' ? (
        <Block title="Papers">
          <Ownership {...fields} />
        </Block>
      ) : null}
      <MoveInCard {...fields} />
      <Block>
        <SimilarUnits label="I have more plots like this" detail="Same layout, same size" {...fields} />
      </Block>
    </>
  );
}

function Sides({ draft, errors, update }: FieldsProps) {
  const side = (label: string, key: 'plotLength' | 'plotBreadth') => (
    <View style={fieldStyles.half}>
      <Field label={label} keyboardType="number-pad" value={draft[key]} onChangeText={(text) => update(sidePatch(draft, key, text))} suffix="feet" error={errors[key]} />
    </View>
  );
  return (
    <>
      <PlotDrawing draft={draft} />
      <View style={fieldStyles.row}>
        {side('Width', 'plotBreadth')}
        {side('Length', 'plotLength')}
      </View>
    </>
  );
}

/** The plot from above, its road at the foot. Not to scale: only the typed sides are said. */
function PlotDrawing({ draft }: Pick<FieldsProps, 'draft'>) {
  const c = useColors();
  const sqft = plotSidesSqft(draft);
  const label = [textStyles.captionStrong, { color: c.ink }];
  return (
    <View style={styles.drawing}>
      <Text style={label}>{draft.plotBreadth ? `${draft.plotBreadth} feet` : 'Width'}</Text>
      <View style={styles.middle}>
        <View style={styles.side} />
        <View style={[styles.plot, { backgroundColor: c.tint, borderColor: c.accent }]}>
          {/* Always mounted, so a screen reader hears the total when it appears. */}
          <Text style={[textStyles.title, styles.centre, { color: c.ink }]} accessibilityLiveRegion="polite">
            {sqft === undefined ? '' : sqft.toLocaleString('en-IN')}
          </Text>
          {sqft === undefined ? null : <Text style={[textStyles.bodySmall, { color: c.ink }]}>sq ft</Text>}
        </View>
        <View style={styles.side}>
          <Text style={label}>{draft.plotLength ? `${draft.plotLength} feet` : 'Length'}</Text>
        </View>
      </View>
      <View style={[styles.road, { backgroundColor: c.line }]} />
      <Text style={[textStyles.caption, { color: c.muted }]}>Road side</Text>
    </View>
  );
}

function Built({ draft, errors, update }: FieldsProps) {
  const ask = branchAsks(draft);
  return (
    <Block title="Building on it">
      {ask.floorsAllowed ? (
        <CountRow
          isTyped
          label="Floors you may build"
          detail="As per the approved plan"
          value={draft.floorsAllowed}
          onChange={(floorsAllowed) => update({ floorsAllowed })}
          max={999}
          error={errors.floorsAllowed}
        />
      ) : null}
      <ChoiceGroup legend="Is anything built there now?" isSegmented options={YES_NO} value={draft.hasConstruction} onChange={(hasConstruction) => update({ hasConstruction })} />
      {draft.hasConstruction === 'yes' ? (
        <CheckGroup legend="What is built?" options={CONSTRUCTION} values={draft.constructionTypes} onChange={(constructionTypes) => update({ constructionTypes })} />
      ) : null}
    </Block>
  );
}

const styles = StyleSheet.create({
  drawing: { alignItems: 'center', gap: 8 },
  middle: { flexDirection: 'row', alignItems: 'center', gap: 10, alignSelf: 'stretch' },
  side: { flex: 1 },
  plot: { width: '46%', minHeight: 170, borderWidth: 2, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  centre: { textAlign: 'center' },
  road: { alignSelf: 'stretch', height: 6, borderRadius: 3 },
});
