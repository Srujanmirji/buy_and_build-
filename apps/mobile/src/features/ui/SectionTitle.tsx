import { StyleSheet, Text, View } from 'react-native';
import { TextLink } from '@/features/ui/TextLink';
import { minTouch, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface SectionTitleProps {
  title: string;
  /** `title`: "New near you". `heading`: a form's group. `group`: small and grey, "Settings". */
  variant?: 'title' | 'heading' | 'group';
  /** The link at the right. `label` is "See all" unless given. */
  action?: { label?: string; onPress: () => void; accessibilityLabel?: string };
  /** The same link as two plain props. `actionLabel` is "See all" unless given. */
  actionLabel?: string;
  onAction?: () => void;
  /** A grey word at the right in place of a link: "Optional". */
  note?: string;
  /** Small print under it: "These open in your browser". */
  detail?: string;
}

/** The title over a section of a page, read out as a heading. The gap above it is the screen's: 32 to 36. */
export function SectionTitle(props: SectionTitleProps) {
  const { title, variant = 'title', actionLabel, onAction, note, detail } = props;
  const action = props.action ?? (onAction && { label: actionLabel, onPress: onAction, accessibilityLabel: undefined });
  const c = useColors();
  const style = { title: textStyles.titleSmall, heading: textStyles.heading, group: textStyles.label }[variant];
  const link = action?.label ?? 'See all';

  return (
    <View>
      <View style={[styles.row, action && styles.withLink]}>
        <Text style={[style, styles.title, { color: variant === 'group' ? c.muted : c.ink }]} accessibilityRole="header">
          {title}
        </Text>
        {action ? (
          <TextLink
            label={link}
            // On its own, "See all" does not say all of what.
            accessibilityLabel={action.accessibilityLabel ?? `${link}, ${title}`}
            onPress={action.onPress}
            variant="section"
            trailingIcon={link === 'Manage' || link.startsWith('See') ? 'chevronRight' : undefined}
          />
        ) : null}
        {note ? <Text style={[textStyles.note, { color: c.muted }]}>{note}</Text> : null}
      </View>
      {detail ? <Text style={[textStyles.caption, styles.detail, { color: c.muted }]}>{detail}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  withLink: { minHeight: minTouch },
  title: { flex: 1 },
  detail: { marginTop: 2 },
});
