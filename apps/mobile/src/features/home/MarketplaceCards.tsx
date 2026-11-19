import { router } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import { goToSection } from '@/features/navigation/goToSection';
import type { SectionId } from '@/features/navigation/sections';
import { Icon } from '@/features/ui/Icon';
import { StatusPill } from '@/features/ui/StatusPill';
import { colors, fonts, radius } from '@/lib/theme';

/** The website's three marketplaces, in its words and with its photographs. */
const MARKETPLACES: readonly {
  title: string;
  detail: string;
  image: ImageSourcePropType;
  section: SectionId;
}[] = [
  {
    title: 'Properties',
    detail: 'Buy, rent or invest in residential and commercial spaces.',
    image: require('../../../assets/home/properties.jpg'),
    section: 'properties',
  },
  {
    title: 'Building Materials',
    detail: 'Construction essentials from local suppliers.',
    image: require('../../../assets/home/materials.jpg'),
    section: 'materials',
  },
  {
    title: 'Local Services',
    detail: 'Find professionals for your construction project.',
    image: require('../../../assets/home/services.jpg'),
    section: 'services',
  },
];

/**
 * The section tiles (0.4). Properties is the section you are in, so it is
 * marked current and opens its search; the other two switch the tab bar.
 */
function open(section: SectionId) {
  if (section === 'properties') router.push('/properties');
  else goToSection('properties', section);
}

export function MarketplaceCards() {
  return (
    <View style={styles.list}>
      {MARKETPLACES.map((item) => (
        <Pressable
          key={item.title}
          onPress={() => open(item.section)}
          style={({ pressed }) => [styles.card, pressed && styles.pressed]}
          accessibilityRole="link"
          accessibilityLabel={`${item.title}. ${item.detail}`}
          accessibilityState={{ selected: item.section === 'properties' }}
        >
          <Image source={item.image} style={styles.photo} resizeMode="cover" />
          <View style={styles.body}>
            <View style={styles.words}>
              <Text style={styles.title}>{item.title}</Text>
              {item.section === 'properties' ? <StatusPill label="You are here" tone="progress" /> : null}
              <Text style={styles.detail}>{item.detail}</Text>
            </View>
            <View style={styles.arrow}>
              <Icon name="arrow" size={20} color={colors.actionText} />
            </View>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 16 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  pressed: { opacity: 0.85 },
  // A fixed height: a bundled image's own size would override an aspect ratio.
  photo: { width: '100%', height: 170, backgroundColor: colors.surfaceDim },
  body: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  words: { flex: 1, gap: 4 },
  title: { fontSize: 20, fontFamily: fonts.headingBold, color: colors.ink },
  detail: { fontSize: 14, lineHeight: 20, fontFamily: fonts.regular, color: colors.muted },
  arrow: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
