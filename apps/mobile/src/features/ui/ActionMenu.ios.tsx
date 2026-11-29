import { Button, Host, Menu, Section } from '@expo/ui/swift-ui';
import { disabled, frame, labelStyle, tint } from '@expo/ui/swift-ui/modifiers';
import { StyleSheet } from 'react-native';
import { useColors } from '@/lib/useColors';
import { minTouch } from '@/lib/theme';
// Type-only, so it is erased: at runtime './ActionMenu' would resolve back to this file.
import type { ActionMenuProps } from './ActionMenu';

/**
 * iPhone: a SwiftUI `Menu` (IOS.md 3.0). It opens from the ⋯ button it was
 * tapped on (motion rule 11, origin awareness), draws destructive items red,
 * and closes on a tap outside, as every iOS menu does. The title heads the
 * menu so it is clear which listing it acts on.
 */
export function ActionMenu({ title, accessibilityLabel, items, isDisabled = false }: ActionMenuProps) {
  const c = useColors();
  return (
    <Host matchContents style={styles.host}>
      <Menu
        // The words are what VoiceOver reads; only the icon is drawn.
        label={accessibilityLabel}
        systemImage="ellipsis"
        modifiers={[
          labelStyle('iconOnly'),
          tint(c.ink),
          frame({ minWidth: minTouch, minHeight: minTouch }),
          disabled(isDisabled),
        ]}
      >
        <Section title={title}>
          {items.map((item) => (
            <Button
              key={item.label}
              label={item.label}
              role={item.isDestructive ? 'destructive' : 'default'}
              onPress={item.onPress}
            />
          ))}
        </Section>
      </Menu>
    </Host>
  );
}

const styles = StyleSheet.create({
  host: { minWidth: minTouch, minHeight: minTouch },
});
