import { StyleSheet, Text, View } from 'react-native';
import Svg, { Rect, Text as SvgText } from 'react-native-svg';
import type { PlotDrawing } from '@buybuild/utils/listing-highlights';
import { fonts, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { Section } from './parts';
import { PLOT_FRAME, plotBox } from './plotBox';

/** A plot drawn to its own shape, with the length of each side and the road in front. */
export function PlotSides({ drawing }: { drawing: PlotDrawing }) {
  const c = useColors();
  const sides = drawing.kind === 'sized' ? drawing : null;
  // With no sides given, an upright shape and the area alone.
  const box = plotBox(sides ? sides.breadthFt / sides.lengthFt : 2 / 3);
  const middle = box.x + box.width / 2;
  const centre = box.y + box.height / 2;
  const said = [
    sides ? `${sides.breadthFt} feet wide, ${sides.lengthFt} feet deep` : null,
    `${drawing.area} square feet`,
    drawing.road,
  ]
    .filter(Boolean)
    .join(', ');
  const side = { fontFamily: fonts.semibold, fontSize: 13, fill: c.ink } as const;

  return (
    <Section title={sides ? 'Size and sides' : 'Size'}>
      <View accessible accessibilityRole="image" accessibilityLabel={`Plan of the plot: ${said}`} style={styles.plan}>
        <Svg width="100%" height={PLOT_FRAME.height} viewBox={`0 0 ${PLOT_FRAME.width} ${PLOT_FRAME.height}`}>
          <Rect {...box} fill={c.tint} stroke={c.accent} strokeWidth={2} />
          {sides ? (
            <>
              {[box.y - 10, box.y + box.height + 20].map((y) => (
                <SvgText key={y} {...side} x={middle} y={y} textAnchor="middle">
                  {`${sides.breadthFt} ft`}
                </SvgText>
              ))}
              <SvgText {...side} x={box.x - 12} y={centre + 5} textAnchor="end">
                {`${sides.lengthFt} ft`}
              </SvgText>
              <SvgText {...side} x={box.x + box.width + 12} y={centre + 5} textAnchor="start">
                {`${sides.lengthFt} ft`}
              </SvgText>
            </>
          ) : null}
          <SvgText x={middle} y={centre + 6} fontFamily={fonts.bold} fontSize={18} fill={c.ink} textAnchor="middle">
            {`${drawing.area} sq ft`}
          </SvgText>
        </Svg>
        {drawing.road ? (
          <View style={[styles.road, { backgroundColor: c.raised }]}>
            <Text style={[textStyles.noteStrong, { color: c.ink }]}>{drawing.road}</Text>
          </View>
        ) : null}
      </View>
    </Section>
  );
}

const styles = StyleSheet.create({
  plan: { gap: 8 },
  road: { minHeight: 44, padding: 10, alignItems: 'center', justifyContent: 'center', borderRadius: radius.control, borderCurve: 'continuous' },
});
