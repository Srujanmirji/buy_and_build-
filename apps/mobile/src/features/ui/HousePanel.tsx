import type { ReactNode, Ref } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from '@/features/ui/Icon';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface HousePanelProps {
  /** `good` for done, `danger` for something refused or failed. */
  look?: 'tint' | 'good' | 'danger';
  /** A picture between the words and the buttons. */
  art?: ReactNode;
  icon?: IconName;
  title: string;
  /**
   * Where to put screen-reader focus. Not with `isAlert`: there the words are
   * read as one element, and the title cannot be focused on its own.
   */
  titleRef?: Ref<Text>;
  message?: string;
  /** Buttons and anything else under the words, full width. */
  children?: ReactNode;
  /** Announces the words as they appear: errors and offline. */
  isAlert?: boolean;
}

/** The big centred message behind an empty, error or done state: an icon in a circle, a title, one sentence, the buttons. */
export function HousePanel({
  look = 'tint',
  art,
  icon,
  title,
  titleRef,
  message,
  children,
  isAlert = false,
}: HousePanelProps) {
  const c = useColors();
  const [ground, ink] = {
    tint: [c.tint, c.ink],
    good: [c.goodPale, c.good],
    danger: [c.dangerPale, c.danger],
  }[look] as [string, string];
  return (
    <View style={styles.panel}>
      {icon ? (
        <View style={[styles.icon, { backgroundColor: ground }]}>
          <Icon name={icon} size={40} color={ink} />
        </View>
      ) : null}
      <View
        collapsable={false}
        accessible={isAlert}
        accessibilityRole={isAlert ? 'alert' : undefined}
        accessibilityLiveRegion={isAlert ? 'polite' : 'none'}
        style={styles.words}
      >
        <Text
          ref={titleRef}
          style={[textStyles.title, styles.centre, { color: c.ink }]}
          accessibilityRole="header"
        >
          {title}
        </Text>
        {message ? (
          <Text
            style={[textStyles.body, styles.centre, styles.message, { color: c.muted }]}
            selectable
          >
            {message}
          </Text>
        ) : null}
      </View>
      {art ? <View style={styles.art}>{art}</View> : null}
      {children ? <View style={styles.actions}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { paddingVertical: 24, paddingHorizontal: 8, alignItems: 'center' },
  icon: {
    width: 92,
    height: 92,
    marginBottom: 18,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: { alignItems: 'center', gap: 8 },
  centre: { textAlign: 'center' },
  message: { maxWidth: 300 },
  art: { marginTop: 18, alignItems: 'center' },
  actions: { alignSelf: 'stretch', marginTop: 22, gap: 10 },
});
