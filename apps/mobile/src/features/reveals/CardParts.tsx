import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from '@/features/ui/Icon';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** An icon in a circle beside its words, in a white card. It opens nothing: `IconRow` is the one that does. */
export function InfoRow({
  icon,
  letter,
  title,
  note,
  isTinted = false,
  children,
}: {
  icon?: IconName;
  /** In the circle in place of an icon: a person's first letter. */
  letter?: string;
  title: string;
  note?: string;
  /** The section's own colour in the circle, for what is new or a person. Grey otherwise. */
  isTinted?: boolean;
  /** At the end: a button, a lock. */
  children?: ReactNode;
}) {
  const c = useColors();
  return (
    <View style={styles.row}>
      <View
        style={[styles.circle, { backgroundColor: isTinted || letter ? c.tint : c.surface }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {icon ? <Icon name={icon} size={21} color={c.ink} /> : null}
        {letter ? (
          <Text style={[textStyles.price, { color: c.ink }]} maxFontSizeMultiplier={1.4}>
            {letter}
          </Text>
        ) : null}
      </View>
      <View style={styles.words}>
        <Text style={[textStyles.rowTitle, { color: c.ink }]}>{title}</Text>
        {note ? <Text style={[textStyles.note, { color: c.muted }]}>{note}</Text> : null}
      </View>
      {children}
    </View>
  );
}

/** A small icon and one line: what signing in gives, what a block does. */
export function IconLine({ icon, words }: { icon: IconName; words: string }) {
  const c = useColors();
  return (
    <View style={styles.line}>
      <Icon name={icon} size={20} color={c.accent} />
      <Text style={[textStyles.body, styles.words, { color: c.ink }]}>{words}</Text>
    </View>
  );
}

/** Something refused or taken away, on pale red. */
export function RedNote({ title, message }: { title: string; message?: string }) {
  const c = useColors();
  return (
    <View
      style={[styles.red, { backgroundColor: c.dangerPale }]}
      accessible
      accessibilityRole="alert"
    >
      <Icon name="block" size={20} color={c.danger} />
      <View style={[styles.words, styles.close]}>
        <Text style={[textStyles.rowTitle, { color: c.ink }]}>{title}</Text>
        {message ? <Text style={[textStyles.body, { color: c.ink }]}>{message}</Text> : null}
      </View>
    </View>
  );
}

/** Pick one, as plain rows with a ring at the end. Put it in a white card. */
export function RadioList<T extends string>({
  question,
  options,
  selected,
  onSelect,
  isRuled = false,
}: {
  /** Said by a screen reader before the answers. */
  question: string;
  options: readonly { id: T; label: string; detail?: string; isDisabled?: boolean }[];
  selected: T | null;
  onSelect: (id: T) => void;
  isRuled?: boolean;
}) {
  const c = useColors();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={question}>
      {options.map(({ id, label, detail, isDisabled = false }, index) => {
        const isOn = id === selected;
        return (
          <Pressable
            key={id}
            onPress={() => onSelect(id)}
            disabled={isDisabled}
            accessibilityRole="radio"
            accessibilityLabel={detail ? `${label}, ${detail}` : label}
            accessibilityState={{ checked: isOn, disabled: isDisabled }}
            style={({ pressed }) => [
              styles.option,
              isRuled && index > 0 && [styles.ruled, { borderColor: c.line }],
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.words}>
              <Text style={[textStyles.rowTitle, { color: isDisabled ? c.muted : c.ink }]}>
                {label}
              </Text>
              {detail ? <Text style={[textStyles.note, { color: c.muted }]}>{detail}</Text> : null}
            </View>
            <RadioMark isOn={isOn} />
          </Pressable>
        );
      })}
    </View>
  );
}

/** The ring at the end of a pick-one row, with a dot in it when chosen. */
export function RadioMark({ isOn }: { isOn: boolean }) {
  const c = useColors();
  return (
    <View style={[styles.ring, { borderColor: c.ink }]}>
      {isOn ? <View style={[styles.dot, { backgroundColor: c.ink }]} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 62, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 12 },
  circle: {
    width: 42,
    height: 42,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: { flex: 1 },
  close: { gap: 2 },
  line: { minHeight: 40, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 13 },
  red: {
    flexDirection: 'row',
    gap: 12,
    padding: 14,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  option: {
    minHeight: 56,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  ruled: { borderTopWidth: 1 },
  ring: {
    width: 22,
    height: 22,
    borderWidth: 2,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 10, height: 10, borderRadius: radius.pill },
  pressed: { opacity: 0.75 },
});
