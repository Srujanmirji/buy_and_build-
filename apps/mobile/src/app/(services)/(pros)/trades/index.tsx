import { useState } from 'react';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { allOf } from '@buybuild/contracts/trade-labels';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { AskUsCard } from '@/features/trades/TintCard';
import { TradeSectionBlock } from '@/features/trades/TradeSectionBlock';
import {
  TRADE_SECTIONS,
  findKinds,
  groupTarget,
  shownSections,
  type TradeGroup,
} from '@/features/trades/catalogue';
import { SEARCH_WORDS_MAX } from '@/features/trades/providerSearch';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SearchPill } from '@/features/ui/SearchPill';
import { Sheet } from '@/features/ui/Sheet';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { useKeyboardInset } from '@/lib/useKeyboardInset';

/**
 * Every kind of work, in the website's groups. The words searched for and the
 * section shown live in the route (`/trades?q=&section=`). The list is bundled
 * with the app, so there is nothing to load or to fail.
 */
export default function AllTrades() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace();
  const keyboard = useKeyboardInset();
  const { isScrolled, scrolling } = useScrolled();
  const {
    q = '',
    section = '',
    all = '',
  } = useLocalSearchParams<{ q?: string; section?: string; all?: string }>();
  // The field keeps its own copy: a value read back from the route would lag behind the typing.
  const [words, setWords] = useState(q);
  const [shownFor, setShownFor] = useState(q);
  if (q !== shownFor) {
    setShownFor(q);
    setWords(q);
  }
  const type = (next: string) => {
    setWords(next);
    setShownFor(next);
    router.setParams({ q: next });
  };
  // Kept after closing, so the sheet slides away with its words.
  const [choosing, setChoosing] = useState<{ group: TradeGroup; isOpen: boolean } | null>(null);
  const openTrade = (trade: string) =>
    router.push({ pathname: '/trades/[trade]', params: { trade, all } });
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
  const shown = shownSections(section);
  const isSearching = words.trim() !== '';

  const pick = (trade: string) => {
    setChoosing((now) => now && { ...now, isOpen: false });
    openTrade(trade);
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: false, title: 'All services' }} />
      <ScrollView
        {...scrolling}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
        style={{ backgroundColor: c.surface, marginBottom: keyboard }}
        contentContainerStyle={{ paddingBottom: PAGE_END + tabSpace }}
      >
        <ScreenHeader
          leading="back"
          onLeading={() => (router.canGoBack() ? router.back() : router.replace('/services'))}
          title="All services"
        >
          <SearchPill
            value={words}
            onChangeText={type}
            placeholder="Mason, plumber, architect"
            maxLength={SEARCH_WORDS_MAX}
          />
          {isSearching ? null : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              style={styles.chips}
              contentContainerStyle={[styles.chipRow, sides]}
              accessibilityLabel="Section"
            >
              {TRADE_SECTIONS.map(({ name }) => (
                <Chip
                  key={name}
                  label={name}
                  isSelected={name === section}
                  isOnHeader
                  // Tapping the chosen section again shows every section.
                  onPress={() => router.setParams({ section: name === section ? '' : name })}
                />
              ))}
            </ScrollView>
          )}
        </ScreenHeader>
        <View style={sides}>
          {isSearching ? (
            <Found words={words.trim()} all={all} onOpen={openTrade} />
          ) : (
            shown.map((each) => (
              <TradeSectionBlock
                key={each.name}
                section={each}
                onOpen={openTrade}
                onChoose={(group) => setChoosing({ group, isOpen: true })}
              />
            ))
          )}
          <View style={styles.ask}>
            <AskUsCard />
          </View>
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} />
      <Sheet
        isVisible={choosing?.isOpen ?? false}
        title={choosing?.group.name ?? ''}
        onClose={() => setChoosing((now) => now && { ...now, isOpen: false })}
      >
        {choosing ? (
          <View style={styles.wrap}>
            <Chip
              label={allOf(choosing.group.name)}
              isSelected={false}
              onPress={() => pick(groupTarget(choosing.group))}
            />
            {choosing.group.kinds.map((kind) => (
              <Chip
                key={kind.slug}
                label={kind.label}
                isSelected={false}
                onPress={() => pick(kind.slug)}
              />
            ))}
          </View>
        ) : null}
      </Sheet>
    </>
  );
}

/** The kinds of work that match, and the way on to businesses that name the words themselves. */
function Found({
  words,
  all,
  onOpen,
}: {
  words: string;
  all: string;
  onOpen: (trade: string) => void;
}) {
  const c = useColors();
  const found = findKinds(words);
  return (
    <View style={styles.found}>
      <Text
        style={[textStyles.heading, { color: c.ink }]}
        accessibilityRole="header"
        accessibilityLiveRegion="polite"
      >
        {found.length === 0
          ? `No kind of work matches “${words}”`
          : `${found.length} ${found.length === 1 ? 'kind' : 'kinds'} of work`}
      </Text>
      <View style={styles.wrap}>
        {found.map((kind) => (
          <Chip
            key={kind.slug}
            label={kind.label}
            isSelected={false}
            onPress={() => onOpen(kind.slug)}
          />
        ))}
      </View>
      <Button
        label={`Search businesses for “${words}”`}
        variant="secondary"
        onPress={() =>
          router.push({ pathname: '/services/search', params: { trade: '', q: words, all } })
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { marginHorizontal: -pageEdge, flexGrow: 0 },
  chipRow: { gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  found: { marginTop: 20, gap: 14 },
  ask: { marginTop: 20 },
});
