import { StyleSheet, View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';
import { useColors } from '@/lib/useColors';
import type { SectionId } from './sections';

const ROOFS = 'M0 46V26h22V12l20-10 20 10v14h26V16h34v10h18L160 6l20 20h22V10h30v16h20l22-18 22 18h18V14h28v12h16l20-14 20 14h14v20z';
const WINDOWS = 'M36 18h12v10H36zM98 24h6v6h-6zM108 24h6v6h-6zM154 22h12v12h-12zM210 18h6v6h-6zM220 18h6v6h-6zM268 22h12v12h-12zM322 20h6v6h-6zM332 20h6v6h-6zM372 26h12v10h-12z';
const BRICKS = [
  'M3.5 1.5h43a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-43a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM153.5 1.5h43a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-43a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM303.5 1.5h43a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-43a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM-21.5 16.5h43a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-43a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM128.5 16.5h43a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-43a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM278.5 16.5h43a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-43a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM428.5 16.5h43a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-43a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM53.5 31.5h43a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-43a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM203.5 31.5h43a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-43a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM353.5 31.5h43a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-43a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z',
  'M53.5 1.5h43a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-43a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM203.5 1.5h43a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-43a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM353.5 1.5h43a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-43a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM28.5 16.5h43a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-43a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM178.5 16.5h43a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-43a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM328.5 16.5h43a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-43a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM-46.5 31.5h43a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-43a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM103.5 31.5h43a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-43a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM253.5 31.5h43a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-43a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM403.5 31.5h43a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-43a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z',
  'M-46.5 1.5h43a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-43a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM103.5 1.5h43a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-43a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM253.5 1.5h43a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-43a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM403.5 1.5h43a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-43a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM78.5 16.5h43a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-43a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM228.5 16.5h43a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-43a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM378.5 16.5h43a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-43a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM3.5 31.5h43a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-43a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM153.5 31.5h43a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-43a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM303.5 31.5h43a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-43a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z',
] as const;
const ROPE = 'M-10 30c60-40 90 20 150 0s80-24 130 0 90 10 150-14';
/** A spanner, a roller, a helmet and a plug along the rope. */
const TOOLS = [
  { x: 52, y: 6, d: 'M21 6.500l-3.500 3.500-3.500-.500-.500-3.500L17 2.500a6 6 0 0 0-7.500 7.700L2.500 17a3 3 0 0 0 4.500 4.500l7-7A6 6 0 0 0 21 6.500z' },
  { x: 142, y: 14, d: 'M4 3h14v3h3v7h-8v3h1v6h-5v-6h1v-5h8V8.500H18V10H4z' },
  { x: 232, y: 6, d: 'M2 17a10 10 0 0 1 7-9.500V13h1.500V5h3v8H15V7.500A10 10 0 0 1 22 17v3H2z' },
  { x: 322, y: 12, d: 'M7 2h2.500v5h5V2H17v5h2v5a7 7 0 0 1-5.500 6.800V22h-3v-3.200A7 7 0 0 1 5 12V7h2z' },
] as const;

/** The strip under a home's search field, in the section's own drawing: a street, a wall, a line of tools. */
export function SectionStrip({ section }: { section: SectionId }) {
  const c = useColors();
  return (
    <View style={styles.strip} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height="100%" viewBox="0 0 412 46" preserveAspectRatio="xMidYMax slice">
        {section === 'properties' ? (
          <>
            <Path d={ROOFS} fill={c.tint} />
            <Path d={WINDOWS} fill={c.accent} opacity={0.55} />
          </>
        ) : section === 'materials' ? (
          BRICKS.map((d, index) => <Path key={d} d={d} fill={index === 1 ? c.tintStrong : c.tint} opacity={index === 2 ? 0.75 : 1} />)
        ) : (
          <>
            <Path d={ROPE} stroke={c.tint} strokeWidth={7} strokeLinecap="round" fill="none" />
            {TOOLS.map((tool) => (
              <G key={tool.x} transform={`translate(${tool.x} ${tool.y})`}>
                <Path d={tool.d} fill={c.accent} fillRule="evenodd" />
              </G>
            ))}
          </>
        )}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({ strip: { height: 46, overflow: 'hidden' } });
