import { router } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import { Icon } from '@/features/ui/Icon';
import { colors, fonts, radius } from '@/lib/theme';

/** The website's three marketplaces, in its words and with its photographs. */
const MARKETPLACES: readonly {
  title: string;
  detail: string;
  image: ImageSourcePropType;
  to: '/properties' | '/materials' | '/services';
}[] = [
  {
    title: 'Properties',
    detail: 'Buy, rent or invest in residential and commercial spaces.',
    image: require('../../../assets/home/properties.jpg'),
    to: '/properties',
  },
  {
    title: 'Building Materials',
    detail: 'Construction essentials from local suppliers.',
    image: require('../../../assets/home/materials.jpg'),
    to: '/materials',
  },
  {
    title: 'Local Services',
    detail: 'Find professionals for your construction project.',
    image: require('../../../assets/home/services.jpg'),
    to: '/services',
  },
];

export function MarketplaceCards() {
  return (
    <View style={styles.list}>
      {MARKETPLACES.map((item) => (
        <Pressable
          key={item.title}
          onPress={() => router.push(item.to)}
          style={({ pressed }) => [styles.card, pressed && styles.pressed]}
          accessibilityRole="link"
          accessibilityLabel={`${item.title}. ${item.detail}`}
        >
          <Image source={item.image} style={styles.photo} resizeMode="cover" />
          <View style={styles.body}>
            <View style={styles.words}>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.detail}>{item.detail}</Text>
            </View>
            <View style={styles.arrow}>
              <Icon name="arrow" size={20} color={colors.action} />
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
