import { useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { AccessibilityInfo, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dealSearch } from '@/features/estate/deals';
import { openSearch } from '@/features/estate/openSearch';
import { MAX_SEARCH_TEXT } from '@/features/estate/searchFilters';
import { useListings, usePlaces } from '@/features/estate/useListings';
import { CityPicker } from '@/features/home/CityPicker';
import { HomeCard } from '@/features/home/HomeCard';
import { HOME_DEALS, chooseCity, citiesToOffer, type HomeDeal } from '@/features/home/homeDeals';
import { homeWords, newestHomes } from '@/features/home/homeListings';
import { HomeLoading } from '@/features/home/HomeLoading';
import { StatusBarCover } from '@/features/home/StatusBarCover';
import { SectionHeader } from '@/features/navigation/SectionHeader';
import { NewProjects } from '@/features/projects/NewProjects';
import { Button } from '@/features/ui/Button';
import { PhotoHero } from '@/features/ui/PhotoHero';
import { ScreenState } from '@/features/ui/ScreenState';
import { SearchPill } from '@/features/ui/SearchPill';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { TextLink } from '@/features/ui/TextLink';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { useReduceMotion } from '@/lib/motion';
import { TIMEOUT_MESSAGE, isOffline } from '@/lib/network';
import { pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { useKeyboardInset } from '@/lib/useKeyboardInset';

/** The newest homes in a city, for sale and for rent: the search answers one of the two at a time. */
function useNewestHomes(cityName: string, isEnabled: boolean) {
  const buy = dealSearch('buy', cityName);
  const rent = dealSearch('rent', cityName);
  const queries = [
    useListings(buy.purpose, buy.filters, isEnabled),
    useListings(rent.purpose, rent.filters, isEnabled),
  ];
  const homes = newestHomes(queries.flatMap((query) => query.data?.items ?? []));
  const failed = queries.find((query) => query.isError && query.data === undefined);
  return {
    ...homes,
    // One of the two failing still leaves homes to show.
    error: homes.featured ? null : (failed?.error ?? null),
    isLoading:
      queries.some((query) => query.isPending) ||
      (!homes.featured && failed !== undefined && queries.some((query) => query.isFetching)),
    refetch: () => queries.forEach((query) => void query.refetch()),
  };
}

/**
 * Properties home: the newest home with a photo, search, and what else is new.
 * The city lives in the URL (project rule), so Back and a shared link restore
 * it; `deal=projects` adds the new projects under the drawn page.
 */
export default function Home() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const isMotionReduced = useReduceMotion();
  const params = useLocalSearchParams<{ deal?: string; city?: string }>();
  const places = usePlaces();
  const cities = citiesToOffer(places.data);
  const city = chooseCity(cities, params.city);
  const cityName = city?.name ?? '';
  // Wait for the city, so the homes are asked for once and for the right place.
  const homes = useNewestHomes(cityName, !places.isPending);

  const [isPickingCity, setPickingCity] = useState(false);
  const [isScrolled, setScrolled] = useState(false);
  const [words, setWords] = useState('');
  const [below, setBelow] = useState(0);
  const keyboard = useKeyboardInset(below);
  const page = useRef<ScrollView>(null);
  const projectsTop = useRef<number | null>(null);

  const scrollToProjects = () => {
    if (projectsTop.current === null) return;
    page.current?.scrollTo({ y: projectsTop.current, animated: !isMotionReduced });
    AccessibilityInfo.announceForAccessibility('New projects');
  };
  const openDeal = (deal: HomeDeal) => {
    if (deal === 'projects') {
      // The first time, the section scrolls to itself once it is laid out.
      router.setParams({ deal });
      return scrollToProjects();
    }
    const { purpose, filters } = dealSearch(deal, cityName);
    openSearch(purpose, filters);
  };
  const openDiscover = () => router.push({ pathname: '/discover', params: city ? { city: city.slug } : {} });
  const retry = () => {
    if (places.isError) void places.refetch();
    homes.refetch();
  };

  const header = (isOnPhoto: boolean) => (
    <SectionHeader
      section="properties"
      place={city?.name ?? null}
      onPickPlace={() => setPickingCity(true)}
      isOnPhoto={isOnPhoto}
    />
  );
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
  const search = (
    <>
      <SearchPill
        value={words}
        onChangeText={setWords}
        placeholder="Search locality, project or landmark"
        maxLength={MAX_SEARCH_TEXT}
        onSubmit={(typed) => {
          const { purpose, filters } = dealSearch('buy', cityName, typed);
          openSearch(purpose, filters);
        }}
      />
      <View style={styles.links}>
        {HOME_DEALS.map((deal) => (
          <TextLink key={deal.id} label={deal.label} variant="toolbar" onPress={() => openDeal(deal.id)} />
        ))}
      </View>
    </>
  );

  const content = () => {
    if (places.isPending || homes.isLoading) return <HomeLoading header={header(true)} />;

    if (homes.error) {
      return (
        <>
          {header(false)}
          <View style={styles.message}>
            {isOffline(homes.error) ? (
              <ScreenState
                kind="offline"
                title="You seem to be offline"
                message="Check your connection and try again."
                action={{ label: 'Try again', onPress: retry }}
              />
            ) : (
              <ScreenState
                kind="error"
                title="Couldn’t load homes"
                message={homes.error.message === TIMEOUT_MESSAGE ? TIMEOUT_MESSAGE : 'Something went wrong. Try again in a moment.'}
                action={{ label: 'Try again', onPress: retry }}
              />
            )}
          </View>
        </>
      );
    }

    const { featured, others } = homes;
    if (!featured) {
      return (
        <>
          {header(false)}
          <ScreenState
            kind="empty"
            title={cityName ? `No homes in ${cityName} yet` : 'No homes yet'}
            message="New homes show here as soon as they are listed."
            action={{ label: 'Browse properties', onPress: openDiscover }}
          />
          <View style={[sides, styles.search]}>{search}</View>
        </>
      );
    }

    const hero = homeWords(featured, new Date());
    return (
      <>
        <PhotoHero
          photo={imageUri(featured.coverImageUrl, API_BASE_URL)}
          hasTopFade
          title={hero.price}
          titleUnit={hero.unit}
          line={hero.line}
          detail={hero.detail}
          top={header(true)}
        >
          <Button label="See this home" onPress={() => router.push(`/properties/${featured.listingCode}`)} />
          {search}
        </PhotoHero>
        <View style={[sides, styles.section]}>
          <SectionTitle title="New near you" action={{ onPress: openDiscover }} />
          <View style={styles.cards}>
            {others.map((listing) => (
              <HomeCard key={listing.listingCode} listing={listing} />
            ))}
            {others.length === 0 ? (
              <Text style={[textStyles.body, { color: c.inkSoft }]}>No other homes here yet.</Text>
            ) : null}
          </View>
        </View>
      </>
    );
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        ref={page}
        style={{ backgroundColor: c.page, marginBottom: keyboard }}
        onLayout={(event) => {
          // The height comes from the event: the measured one can be a layout behind.
          const end = event.nativeEvent.layout.height + keyboard;
          event.currentTarget.measureInWindow((_x, y) => setBelow(Math.max(0, windowHeight - y - end)));
        }}
        onScroll={(event) => setScrolled(event.nativeEvent.contentOffset.y > 8)}
        scrollEventThrottle={32}
        contentContainerStyle={styles.page}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
      >
        {content()}
        {params.deal === 'projects' && !places.isPending && !homes.isLoading && !homes.error ? (
          <View
            style={[sides, styles.section]}
            onLayout={(event) => {
              const isFirst = projectsTop.current === null;
              projectsTop.current = event.nativeEvent.layout.y;
              if (isFirst) scrollToProjects();
            }}
          >
            <NewProjects cityName={cityName} />
          </View>
        ) : null}
      </ScrollView>
      <StatusBarCover isShown={isScrolled} />

      <CityPicker
        isVisible={isPickingCity}
        places={cities}
        chosenSlug={city?.slug ?? null}
        onChoose={(slug) => {
          setPickingCity(false);
          router.setParams({ city: slug });
        }}
        onClose={() => setPickingCity(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingBottom: 48 },
  // Offline is drawn 176 under the section switch; the message brings 48 of its own.
  message: { paddingTop: 128 },
  search: { gap: 12 },
  // Wraps at the largest text sizes, where the four no longer fit across.
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 16 },
  section: { paddingTop: 44 },
  cards: { marginTop: 12, gap: 40 },
});
