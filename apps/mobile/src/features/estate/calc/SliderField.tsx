import { useRef, useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
} from 'react-native';
import { cleanNumber, groupIndian } from '@/features/ui/numberText';
import { minTouch, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { shareAlong, stepBy, valueAlong } from './calcModel';

const THUMB = 30;
/** Holds "₹99,99,99,999" at normal text size. */
const BOX_WIDTH = 142;

export interface SliderFieldProps {
  label: string;
  /** What was typed or slid to, digits only. It may be past `max`: the thumb then rests at the end. */
  value: string;
  onChange: (digits: string) => void;
  min: number;
  max: number;
  step: number;
  /** The words under the two ends. */
  ends: [string, string];
  prefix?: string;
  suffix?: string;
  hasDecimals?: boolean;
  maxLength: number;
  hasError?: boolean;
}

/** A number to slide to, or to type exactly in the box beside its name. */
export function SliderField({
  label,
  value,
  onChange,
  min,
  max,
  step,
  ends,
  prefix,
  suffix,
  hasDecimals = false,
  maxLength,
  hasError = false,
}: SliderFieldProps) {
  const c = useColors();
  const { fontScale } = useWindowDimensions();
  const [isFocused, setFocused] = useState(false);
  const [track, setTrack] = useState(0);
  const share = shareAlong(Number(value), min, max);
  const slide = (x: number) => onChange(String(valueAlong(x / track, min, max, step)));
  const nudge = (by: number) => onChange(String(stepBy(Number(value), by * step, min, max)));

  // Where the touch began: `x` along the slider, the rest on the screen. A finger that moves off the thumb still counts from there.
  const start = useRef({ x: 0, pageX: 0, pageY: 0 });
  const begin = ({ nativeEvent: { locationX, pageX, pageY } }: GestureResponderEvent) => {
    start.current = { x: locationX - THUMB / 2, pageX, pageY };
  };
  const follow = ({ nativeEvent: { pageX, pageY } }: GestureResponderEvent) => {
    const dx = pageX - start.current.pageX;
    // A finger going up or down is scrolling the page.
    if (Math.abs(dx) >= Math.abs(pageY - start.current.pageY)) slide(start.current.x + dx);
  };
  const said = [prefix, groupIndian(value), suffix].filter(Boolean).join(' ');

  return (
    <View>
      <View style={styles.top}>
        <Text style={[textStyles.rowTitle, styles.label, { color: c.ink }]}>{label}</Text>
        <View
          style={[
            styles.box,
            { width: BOX_WIDTH * Math.min(fontScale, 1.6) },
            { backgroundColor: c.surface, borderColor: hasError ? c.danger : c.controlLine },
            isFocused && [styles.focused, { outlineColor: c.ink }],
          ]}
        >
          {prefix ? <Text style={[textStyles.rowTitle, { color: c.ink }]}>{prefix}</Text> : null}
          <TextInput
            value={groupIndian(value)}
            onChangeText={(text) => {
              const next = cleanNumber(text, hasDecimals);
              if (next.length <= maxLength) onChange(next);
            }}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            keyboardType={hasDecimals ? 'decimal-pad' : 'number-pad'}
            cursorColor={c.ink}
            accessibilityLabel={suffix ? `${label}, ${suffix}` : label}
            style={[textStyles.rowTitle, styles.input, { color: c.ink }]}
          />
          {suffix ? <Text style={[textStyles.rowTitle, { color: c.ink }]}>{suffix}</Text> : null}
        </View>
      </View>
      <View
        onStartShouldSetResponder={() => true}
        onResponderGrant={begin}
        onResponderMove={follow}
        onResponderRelease={follow}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={`${label}, slider`}
        accessibilityValue={{ text: said }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) =>
          nudge(nativeEvent.actionName === 'increment' ? 1 : -1)
        }
        onLayout={({ nativeEvent }) => setTrack(Math.max(1, nativeEvent.layout.width - THUMB))}
        style={styles.slider}
      >
        {/* Only the whole slider takes touches, so a touch is measured from its left edge. */}
        <View style={[styles.line, { backgroundColor: c.tintStrong }]}>
          <View style={[styles.done, { width: `${share * 100}%`, backgroundColor: c.action }]} />
        </View>
        <View
          style={[
            styles.thumb,
            { left: share * track, backgroundColor: c.page, borderColor: c.ink },
          ]}
        />
      </View>
      <View style={styles.ends}>
        {ends.map((end) => (
          <Text key={end} style={[textStyles.note, { color: c.muted }]}>
            {end}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 6 },
  label: { flex: 1, minWidth: 90 },
  box: {
    minHeight: minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  input: { flex: 1, minWidth: 0, minHeight: minTouch - 2, padding: 0, textAlign: 'right' },
  focused: { outlineWidth: 3, outlineOffset: 3 },
  slider: { height: minTouch, justifyContent: 'center' },
  line: {
    height: 6,
    marginHorizontal: THUMB / 2,
    borderRadius: radius.pill,
    overflow: 'hidden',
    pointerEvents: 'none',
  },
  done: { height: 6 },
  thumb: {
    position: 'absolute',
    width: THUMB,
    height: THUMB,
    borderWidth: 2,
    borderRadius: radius.pill,
    pointerEvents: 'none',
  },
  ends: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
});
