import { useState } from 'react';
import { router } from 'expo-router';
import { ImageBackground, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { searchParam, webSearchUrl } from '@/features/estate/savedSearch';
import { EMPTY_FILTERS, type SearchFilters } from '@/features/estate/searchFilters';
import { goToSection } from '@/features/navigation/goToSection';
import { Icon, type IconName } from '@/features/ui/Icon';
import { colors, fonts, radius } from '@/lib/theme';

const HERO = require('../../../assets/home/hero.jpg');

type Mode = 'properties' | 'materials' | 'services';

const MODES: readonly { id: Mode; label: string }[] = [
  { id: 'properties', label: 'Properties' },
  { id: 'materials', label: 'Materials' },
  { id: 'services', label: 'Services' },
];

/** The website's popular searches, as app filters. Every one is for sale, as on the site. */
const POPULAR: readonly { label: string; filters: Partial<SearchFilters> }[] = [
  { label: '2 BHK Flats', filters: { propertyTypes: ['apartment'], bedrooms: ['2'] } },
  { label: '3 BHK Flats', filters: { propertyTypes: ['apartment'], bedrooms: ['3'] } },
  { label: 'Villas', filters: { propertyTypes: ['villa'] } },
  { label: 'Residential Plots', filters: { propertyTypes: ['plot', 'agricultural'] } },
  {
    label: 'Commercial Spaces',
    filters: { propertyTypes: ['commercial_office', 'commercial_shop', 'warehouse', 'industrial'] },
  },
];

/**
 * Materials and services have no search of their own in the app yet, so their
 * tabs offer the list rather than a box that would ignore what was typed.
 */
const BROWSE: Record<
  Exclude<Mode, 'properties'>,
  { text: string; button: string; icon: IconName }
> = {
  materials: {
    text: 'Cement, steel, plywood and more from sellers who deliver to your pincode.',
    button: 'Browse materials',
    icon: 'building',
  },
  services: {
    text: 'Architects, contractors, electricians and plumbers near you.',
    button: 'Find services',
    icon: 'user',
  },
};

function openProperties(filters: Partial<SearchFilters>) {
  const url = webSearchUrl('sale', { ...EMPTY_FILTERS, ...filters });
  router.push({ pathname: '/properties', params: { search: searchParam(url) } });
}

/**
 * The website's hero: the promise in three lines, the last in orange, over
 * the house photograph, and the search card beneath it.
 */
export function HomeHero() {
  const [mode, setMode] = useState<Mode>('properties');
  const [q, setQ] = useState('');
  const [city, setCity] = useState('');

  return (
    <View>
      <ImageBackground
        source={HERO}
        style={styles.hero}
        imageStyle={styles.heroImage}
        resizeMode="cover"
      >
        {/* A wash of the page colour keeps ink text at full contrast over the photo. */}
        <View style={styles.wash}>
          <Text style={styles.eyebrow}>India’s 3-in-1 construction marketplace</Text>
          <Text style={styles.headline} accessibilityRole="header">
            Build better.{'\n'}Find faster.{'\n'}
            <Text style={styles.headlineAccent}>Live smarter.</Text>
          </Text>
          <Text style={styles.lead}>
            Properties, construction materials and trusted local services — everything you need to
            build better, find faster and live smarter.
          </Text>
        </View>
      </ImageBackground>

      <View style={styles.card}>
        <View style={styles.tabs} accessibilityRole="tablist">
          {MODES.map((option) => {
            const isOn = option.id === mode;
            return (
              <Pressable
                key={option.id}
                onPress={() => setMode(option.id)}
                style={[styles.tab, isOn && styles.tabOn]}
                accessibilityRole="tab"
                accessibilityState={{ selected: isOn }}
              >
                <Text style={[styles.tabText, isOn && styles.tabTextOn]}>{option.label}</Text>
              </Pressable>
            );
          })}
        </View>

        {mode === 'properties' ? (
          <View style={styles.form}>
            <View style={styles.field}>
              <Icon name="search" size={20} />
              <TextInput
                value={q}
                onChangeText={setQ}
                placeholder="Search flats, villas, plots…"
                placeholderTextColor={colors.placeholder}
                style={styles.input}
                returnKeyType="search"
                onSubmitEditing={() => openProperties({ q, city })}
                accessibilityLabel="Search properties"
              />
            </View>
            <View style={styles.field}>
              <Icon name="pin" size={20} />
              <TextInput
                value={city}
                onChangeText={setCity}
                placeholder="Any city"
                placeholderTextColor={colors.placeholder}
                style={styles.input}
                autoCapitalize="words"
                returnKeyType="search"
                onSubmitEditing={() => openProperties({ q, city })}
                accessibilityLabel="City"
              />
            </View>
            <Pressable
              onPress={() => openProperties({ q, city })}
              style={({ pressed }) => [styles.search, pressed && styles.searchPressed]}
              accessibilityRole="button"
            >
              <Text style={styles.searchText}>Search</Text>
              <Icon name="arrow" size={18} color={colors.onAction} />
            </Pressable>

            <Text style={styles.popularLabel}>Popular:</Text>
            <View style={styles.chips}>
              {POPULAR.map((tag) => (
                <Pressable
                  key={tag.label}
                  onPress={() => openProperties(tag.filters)}
                  style={({ pressed }) => [styles.chip, pressed && styles.chipPressed]}
                  accessibilityRole="link"
                >
                  <Text style={styles.chipText}>{tag.label}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : (
          <View style={styles.form}>
            <Text style={styles.browseText}>{BROWSE[mode].text}</Text>
            <Pressable
              onPress={() => goToSection('properties', mode)}
              style={({ pressed }) => [styles.search, pressed && styles.searchPressed]}
              accessibilityRole="button"
            >
              <Text style={styles.searchText}>{BROWSE[mode].button}</Text>
              <Icon name="arrow" size={18} color={colors.onAction} />
            </Pressable>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { marginHorizontal: -20 },
  heroImage: { opacity: 0.9 },
  wash: {
    backgroundColor: colors.pageWash,
    paddingHorizontal: 20,
    paddingTop: 28,
    paddingBottom: 72,
    gap: 14,
  },
  eyebrow: {
    fontSize: 12,
    fontFamily: fonts.semibold,
    color: colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  headline: {
    fontSize: 40,
    lineHeight: 44,
    fontFamily: fonts.heading,
    color: colors.ink,
    letterSpacing: -1,
  },
  headlineAccent: { color: colors.actionText },
  lead: { fontSize: 16, lineHeight: 24, fontFamily: fonts.regular, color: colors.ink },
  card: {
    marginTop: -48,
    backgroundColor: colors.surface,
    borderRadius: radius.sheet,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.ink,
    shadowOpacity: 0.1,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  tabs: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingHorizontal: 8,
  },
  tab: {
    flex: 1,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
    marginBottom: -1,
  },
  tabOn: { borderBottomColor: colors.actionText },
  tabText: { fontSize: 15, fontFamily: fonts.semibold, color: colors.muted },
  tabTextOn: { color: colors.actionText },
  form: { padding: 16, gap: 12 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.control,
    borderRadius: radius.control,
  },
  input: {
    flex: 1,
    fontSize: 16,
    fontFamily: fonts.regular,
    color: colors.ink,
    paddingVertical: 12,
  },
  search: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: radius.control,
    backgroundColor: colors.action,
  },
  searchPressed: { backgroundColor: colors.actionPressed },
  searchText: { fontSize: 16, fontFamily: fonts.bold, color: colors.onAction },
  popularLabel: { fontSize: 13, fontFamily: fonts.bold, color: colors.ink, marginTop: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipPressed: { backgroundColor: colors.actionPale },
  chipText: { fontSize: 14, fontFamily: fonts.medium, color: colors.body },
  browseText: { fontSize: 15, lineHeight: 22, fontFamily: fonts.regular, color: colors.body },
});
