import { useState, type ReactNode, type Ref } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { HouseShape } from '@/features/ui/HouseShape';
import { Icon, type IconName } from '@/features/ui/Icon';
import { toneColors, type SectionTone } from '@/features/ui/tone';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface HousePanelProps {
  tone?: SectionTone;
  /** A picture between the words and the buttons. */
  art?: ReactNode;
  icon?: IconName;
  /** A 72 tile with tighter corners, as the product page's pincode house draws it. */
  hasLargeIcon?: boolean;
  /** A 112 tile with a 60 icon, as the empty notifications page draws it. */
  hasHugeIcon?: boolean;
  title: string;
  /**
   * Where to put screen-reader focus. Not with `isAlert`: there the words are
   * read as one element, and the title cannot be focused on its own.
   */
  titleRef?: Ref<Text>;
  /** For a title drawn on one line that is wider than the usual 280. Only under an icon, where the roof is wide enough. */
  isTitleWide?: boolean;
  message?: string;
  /** Buttons and anything else under the words, stretched to the walls. */
  children?: ReactNode;
  /** A white house, for a ground already flooded with the section's colour (a section home). */
  isOnColour?: boolean;
  /** Announces the words as they appear: errors and offline. */
  isAlert?: boolean;
}

/**
 * The tall house behind an empty, error or done state. The house is drawn to the
 * panel's measured size, so large text makes it taller and never spills out.
 */
export function HousePanel({
  tone = 'neutral',
  art,
  icon,
  hasLargeIcon = false,
  hasHugeIcon = false,
  title,
  titleRef,
  isTitleWide = false,
  message,
  children,
  isOnColour = false,
  isAlert = false,
}: HousePanelProps) {
  const c = useColors();
  const window = useWindowDimensions();
  const [size, setSize] = useState({ width: window.width - pageEdge * 2, height: 0 });
  const roof = Math.round(size.width / 4);
  const { fill } = toneColors(tone);

  return (
    <View style={styles.panel} onLayout={({ nativeEvent }) => setSize(nativeEvent.layout)}>
      {size.height > 0 ? (
        <View style={styles.shape}>
          <HouseShape width={size.width} height={size.height} roof={roof} fill={isOnColour ? c.page : fill} />
        </View>
      ) : null}
      <View style={[styles.content, { paddingTop: icon ? Math.round(roof * 0.8) : roof }]}>
        {icon ? (
          <View style={[styles.icon, hasLargeIcon && styles.largeIcon, hasHugeIcon && styles.hugeIcon, { backgroundColor: isOnColour ? fill : c.page }]}>
            <Icon name={icon} size={hasHugeIcon ? 60 : hasLargeIcon ? 36 : 32} color={c.ink} />
          </View>
        ) : null}
        <View
          collapsable={false}
          accessible={isAlert}
          accessibilityRole={isAlert ? 'alert' : undefined}
          accessibilityLiveRegion={isAlert ? 'polite' : 'none'}
          style={styles.words}
        >
          <Text ref={titleRef} style={[textStyles.title, styles.centre, isTitleWide ? styles.wideTitle : styles.title, { color: c.ink }]} accessibilityRole="header">
            {title}
          </Text>
          {message ? (
            <Text style={[textStyles.body, styles.centre, styles.message, { color: c.ink }]} selectable>
              {message}
            </Text>
          ) : null}
        </View>
        {art ? <View style={styles.art}>{art}</View> : null}
        {children ? <View style={styles.actions}>{children}</View> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // The drawn house is at least this tall, with its buttons on the floor.
  panel: { alignSelf: 'stretch', minHeight: 420, borderBottomLeftRadius: 24, borderBottomRightRadius: 24, overflow: 'hidden' },
  shape: { position: 'absolute', top: 0, left: 0 },
  content: { flexGrow: 1, alignItems: 'center', paddingHorizontal: 24, paddingBottom: 24 },
  icon: { width: 64, height: 64, borderRadius: 20, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center', marginBottom: 18 },
  largeIcon: { width: 72, height: 72, borderRadius: radius.control, marginBottom: 20 },
  hugeIcon: { width: 112, height: 112, borderRadius: 34, marginBottom: 18 },
  words: { alignItems: 'center', gap: 8 },
  centre: { textAlign: 'center' },
  // Narrow enough to stay clear of the sloping roof.
  title: { maxWidth: 280 },
  wideTitle: { maxWidth: 324 },
  message: { maxWidth: 300 },
  art: { alignSelf: 'stretch', alignItems: 'center', marginTop: 16 },
  actions: { alignSelf: 'stretch', gap: 10, marginTop: 'auto', paddingTop: 32 },
});
