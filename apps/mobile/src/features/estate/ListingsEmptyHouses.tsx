import { router } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Button } from '@/features/ui/Button';
import { HousePanel } from '@/features/ui/HousePanel';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { PICTURES } from '@/features/ui/pictures';
import { radius, stackFromScale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { Block } from './post/parts';
import { FactRow, LinkRows } from './SellParts';

/** The kinds of place `/sell/property?kind=` can open the form at. */
const KINDS = [
  { kind: 'residential', label: 'Flat or house', picture: PICTURES.villa },
  { kind: 'plot', label: 'Plot', picture: PICTURES.plot },
  { kind: 'commercial', label: 'Office or shop', picture: PICTURES.commercial_office },
] as const;

/** The two faces of My listings with nothing to list (boards ListingsEmpty, ListingsNoMatch). */

/** Nothing posted at all: a dashed place for the first one, and the way to post. */
export function NothingPosted({
  onPost,
}: {
  onPost: (kind?: (typeof KINDS)[number]['kind']) => void;
}) {
  const c = useColors();
  const isStacked = useWindowDimensions().fontScale > stackFromScale;
  return (
    <View style={styles.page}>
      <View style={[styles.place, { borderColor: c.controlLine }]}>
        <HousePanel
          icon="home"
          title="Nothing posted yet"
          message="Post a home, shop, office or plot. It will show here with how many people asked."
        >
          <Button label="Post a property" onPress={() => onPost()} />
        </HousePanel>
      </View>
      <View style={styles.section}>
        <SectionTitle title="What do you have?" />
        <View style={styles.kinds}>
          {KINDS.map(({ kind, label, picture }) => (
            <Pressable
              key={kind}
              onPress={() => onPost(kind)}
              accessibilityRole="button"
              accessibilityLabel={`Post: ${label}`}
              style={({ pressed }) => [
                styles.kind,
                isStacked && styles.kindWide,
                pressed && styles.pressed,
              ]}
            >
              <Image
                source={picture ?? undefined}
                style={[styles.kindPhoto, isStacked && styles.kindPhotoWide]}
                accessibilityIgnoresInvertColors
              />
              <Text style={[textStyles.captionStrong, styles.centre, { color: c.ink }]}>
                {label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
      <Block>
        <FactRow
          icon="pencil"
          title="Started on the website?"
          note="Sign in there with the same number and it shows here too"
        />
      </Block>
      <LinkRows
        rows={[
          {
            icon: 'people',
            title: 'See what buyers want',
            value: 'Opens once your listing is live and checked',
            onPress: () => router.push('/requirements/board'),
          },
        ]}
      />
    </View>
  );
}

/** A filter with nothing in it: what it means, and Show all. */
export function NoneInFilter({
  title,
  message,
  isRented,
  onShowAll,
  children,
}: {
  title: string;
  message: string;
  isRented: boolean;
  onShowAll: () => void;
  children?: React.ReactNode;
}) {
  return (
    <View style={styles.page}>
      <HousePanel icon="key" title={title} message={message}>
        <View style={styles.showAll}>
          <Button label="Show all" onPress={onShowAll} />
        </View>
      </HousePanel>
      {children ? (
        <View style={styles.section}>
          <SectionTitle title="Found someone already?" />
          {children}
        </View>
      ) : null}
      {isRented ? (
        <Block>
          <FactRow
            icon="back"
            title="Deal fell through?"
            note="Put it back on the market any time"
          />
        </Block>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: 12 },
  section: { marginTop: 8, gap: 12 },
  showAll: { alignSelf: 'center', minWidth: 180 },
  centre: { textAlign: 'center' },
  kinds: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kind: { flexGrow: 1, flexBasis: '28%', gap: 6 },
  kindWide: { flexBasis: '100%' },
  kindPhoto: { width: '100%', height: 78, borderRadius: radius.control },
  kindPhotoWide: { height: 140 },
  pressed: { opacity: 0.75 },
  place: {
    padding: 14,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
});
