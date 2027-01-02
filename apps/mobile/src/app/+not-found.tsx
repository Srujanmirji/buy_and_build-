import { useState, type ReactNode } from 'react';
import { Stack, router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';
import { NoteCard } from '@/features/account/NoteCard';
import { searchForWords } from '@/features/estate/deals';
import { searchParam, webSearchUrl } from '@/features/estate/savedSearch';
import { MAX_SEARCH_TEXT } from '@/features/estate/searchFilters';
import { goToSection } from '@/features/navigation/goToSection';
import type { SectionId } from '@/features/navigation/sections';
import { Button } from '@/features/ui/Button';
import { Photo } from '@/features/ui/Photo';
import { PICTURES } from '@/features/ui/pictures';
import { PlainBag } from '@/features/ui/PlainBag';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SearchPill } from '@/features/ui/SearchPill';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { TextLink } from '@/features/ui/TextLink';
import { displayMaxScale, pageEdge, radius, textStyles, tileLabelMaxScale } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const DRAWN = { width: 380, height: 130 };

/** An old or mistyped link: the app's own page, instead of the router's developer one. */
export default function NotFound() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { isScrolled, scrolling } = useScrolled();
  const [words, setWords] = useState('');
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
  const streetWidth = width - pageEdge * 2 - insets.left - insets.right;
  const search = (what: string) => {
    const q = what.trim();
    const { purpose, filters } = searchForWords('buy', '', q);
    if (q) router.replace({ pathname: '/properties', params: { search: searchParam(webSearchUrl(purpose, filters)) } });
  };

  return (
    <View style={[styles.screen, { backgroundColor: c.surface }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        {...scrolling}
      >
        <ScreenHeader leading="back" title="Back" />
        <View style={[styles.page, sides]}>
          <Street width={streetWidth} height={(streetWidth * DRAWN.height) / DRAWN.width} />
          <View style={styles.words}>
            <Text accessibilityRole="header" style={[textStyles.headline, styles.centre, { color: c.ink }]} maxFontSizeMultiplier={displayMaxScale}>
              Nothing at this address
            </Text>
            <Text style={[textStyles.body, styles.centre, styles.message, { color: c.muted }]}>
              The link may be old, or a letter in it may be wrong. Try searching for what you wanted.
            </Text>
          </View>
          <SearchPill placeholder="Area, project or landmark" value={words} onChangeText={setWords} maxLength={MAX_SEARCH_TEXT} onSubmit={search} />
          <Button label="Go home" accessibilityLabel="Go to Home" onPress={() => router.replace('/')} />
          <View style={styles.straight}>
            <SectionTitle title="Or go straight to" />
            <View style={styles.tiles}>
              <Tile label="Properties" to="properties">
                <Photo source={PICTURES.apartment} />
              </Tile>
              <Tile label="Materials" to="materials">
                <PlainBag width={42} />
              </Tile>
              <Tile label="Services" to="services">
                <Photo source={PICTURES.painting} />
              </Tile>
            </View>
          </View>
          <NoteCard icon="help" message="Did our own link bring you here?" tone="plain">
            <TextLink label="Tell us" onPress={() => router.push('/support/new')} isAtEnd />
          </NoteCard>
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} />
    </View>
  );
}

function Tile({ label, to, children }: { label: string; to: SectionId; children: ReactNode }) {
  const c = useColors();
  return (
    <Pressable
      onPress={() => (to === 'properties' ? router.replace('/') : goToSection('properties', to))}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
    >
      <View style={[styles.photo, { backgroundColor: c.tint }]}>{children}</View>
      <Text style={[textStyles.labelSmall, styles.centre, { color: c.ink }]} maxFontSizeMultiplier={tileLabelMaxScale}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Two houses and the empty plot where the one asked for should be. */
function Street({ width, height }: { width: number; height: number }) {
  const c = useColors();
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={width} height={height} viewBox={`0 0 ${DRAWN.width} ${DRAWN.height}`}>
        <House x={6} />
        <Path d="M134 126V46L190 4l56 42v80" fill="none" stroke={c.controlLine} strokeWidth={3} strokeDasharray="6 7" />
        <Path
          d="M171 72a16 16 0 1 0 32 0a16 16 0 1 0 -32 0M199 84l15 15"
          fill="none"
          stroke={c.ink}
          strokeWidth={5}
          strokeLinecap="round"
        />
        <House x={262} />
        <Path d={`M0 128H${DRAWN.width}`} stroke={c.ink} strokeWidth={4} />
      </Svg>
    </View>
  );
}

/** A house 112 wide with two windows and a door, its left wall at `x`. */
function House({ x }: { x: number }) {
  const c = useColors();
  return (
    <>
      <Path d={`M${x} 126V42L${x + 56} 0l56 42v84z`} fill={c.action} />
      <Rect x={x + 22} y={54} width={24} height={26} rx={4} fill={c.page} />
      <Rect x={x + 66} y={54} width={24} height={26} rx={4} fill={c.page} />
      <Rect x={x + 44} y={92} width={24} height={34} fill={c.ink} />
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingTop: 48, gap: 12 },
  words: { marginTop: 14, marginBottom: 6, alignItems: 'center', gap: 8 },
  centre: { textAlign: 'center' },
  message: { maxWidth: 300 },
  straight: { marginTop: 10, gap: 10 },
  tiles: { flexDirection: 'row', gap: 10 },
  tile: { flex: 1, gap: 6 },
  photo: { height: 78, borderRadius: radius.control, borderCurve: 'continuous', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.75 },
});
