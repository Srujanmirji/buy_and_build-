import { Host, Picker, Text } from '@expo/ui/swift-ui';
import { accessibilityLabel as a11yLabel, controlSize, pickerStyle, tag } from '@expo/ui/swift-ui/modifiers';
import { StyleSheet } from 'react-native';
// Type-only, so it is erased: at runtime './Segmented' would resolve back to this file.
import type { SegmentedProps } from './Segmented';

/**
 * iPhone: the system segmented control, a real SwiftUI `Picker` with the
 * segmented style (IOS.md 3.0). iOS draws the selection, the motion and the
 * label sizing, and it scales with Dynamic Type and reads in VoiceOver as
 * the system control does. Android keeps `Segmented.tsx`.
 *
 * Labels use the system font, as every system control does; Inter stays on
 * our own text around it.
 */
export function Segmented<T extends string>({ options, selected, onSelect, accessibilityLabel }: SegmentedProps<T>) {
  return (
    <Host matchContents={{ vertical: true }} style={styles.host}>
      <Picker<T>
        selection={selected}
        onSelectionChange={onSelect}
        // Large: taller than the default, nearer the 44 pt target.
        modifiers={[pickerStyle('segmented'), controlSize('large'), a11yLabel(accessibilityLabel)]}
      >
        {options.map((option) => (
          <Text key={option.id} modifiers={[tag(option.id)]}>
            {option.label}
          </Text>
        ))}
      </Picker>
    </Host>
  );
}

const styles = StyleSheet.create({
  host: { alignSelf: 'stretch' },
});
