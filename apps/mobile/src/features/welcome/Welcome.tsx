import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { Photo } from '@/features/ui/Photo';
import { PICTURES } from '@/features/ui/pictures';
import { PlainBag } from '@/features/ui/PlainBag';
import { StickyAction } from '@/features/ui/StickyAction';
import { displayMaxScale, pageEdge, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { Logo } from './Logo';

const PHOTO_HEIGHT = 210 * scale;
/** How much of the photo stands on the colour. */
const PHOTO_ON_COLOUR = 72;

/** The first thing a new person sees, once. Browsing needs no account, so signing in is the second way on, not a gate. */
export function Welcome({ onBrowse, onSignIn }: { onBrowse: () => void; onSignIn: () => void }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };

  return (
    <View style={[styles.page, { backgroundColor: c.surface }]}>
      <ScrollView contentContainerStyle={styles.content} bounces={false}>
        <View
          style={[styles.top, sides, { backgroundColor: c.action, paddingTop: insets.top + 16 }]}
        >
          <Logo width={86} />
          <Text
            style={[textStyles.display, styles.headline, { color: c.onAction }]}
            maxFontSizeMultiplier={displayMaxScale}
            accessibilityRole="header"
          >
            {'Find a home.\nOr build your own.'}
          </Text>
          <Text style={[textStyles.body, { color: c.onAction }]}>
            One app, from the plot to the last switch.
          </Text>
        </View>
        <View style={sides}>
          <View style={styles.photo}>
            <Photo source={PICTURES.villaBanner} />
          </View>
          <View style={[styles.card, { backgroundColor: c.page }]}>
            <Section title="Properties" words="Buy, rent or sell, straight from owners and agents">
              <Photo source={PICTURES.apartment} />
            </Section>
            <Section
              title="Materials"
              words={
                MATERIALS_ORDERING
                  ? 'Cement, steel and tiles, sent to your site'
                  : 'Cement, steel and tiles from shops near you'
              }
              hasLine
            >
              <View style={[styles.bag, { backgroundColor: c.tint }]}>
                <PlainBag width={46} />
              </View>
            </Section>
            <Section
              title="Services"
              words="Masons, plumbers and architects who work near you"
              hasLine
            >
              <Photo source={PICTURES.masonry} />
            </Section>
          </View>
          <View style={styles.free}>
            <Icon name="check" color={c.good} />
            <Text style={[textStyles.body, styles.words, { color: c.ink }]}>
              {`Free to look around. Sign in only when you want to call, save or ${MATERIALS_ORDERING ? 'order' : 'post'}.`}
            </Text>
          </View>
        </View>
      </ScrollView>
      <StickyAction
        secondary={<Button label="Look around" variant="secondary" onPress={onBrowse} />}
      >
        <Button label="Sign in" onPress={onSignIn} />
      </StickyAction>
    </View>
  );
}

function Section({
  title,
  words,
  hasLine = false,
  children,
}: {
  title: string;
  words: string;
  hasLine?: boolean;
  children: ReactNode;
}) {
  const c = useColors();
  return (
    <View style={[styles.section, hasLine && [styles.line, { borderTopColor: c.line }]]}>
      <View style={styles.square}>{children}</View>
      <View style={styles.words}>
        <Text style={[textStyles.heading, { color: c.ink }]}>{title}</Text>
        <Text style={[textStyles.body, { color: c.muted }]}>{words}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { paddingBottom: 24 },
  top: {
    paddingBottom: PHOTO_ON_COLOUR + 20,
    borderBottomLeftRadius: radius.sheet,
    borderBottomRightRadius: radius.sheet,
    borderCurve: 'continuous',
  },
  headline: { marginTop: 16, marginBottom: 6 },
  photo: {
    height: PHOTO_HEIGHT,
    marginTop: -PHOTO_ON_COLOUR,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  card: {
    marginTop: 14,
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  section: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 },
  line: { borderTopWidth: 1 },
  square: {
    width: 76,
    height: 76,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  bag: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, minWidth: 0, gap: 2 },
  free: { flexDirection: 'row', gap: 10, paddingTop: 16, paddingHorizontal: 2 },
});
