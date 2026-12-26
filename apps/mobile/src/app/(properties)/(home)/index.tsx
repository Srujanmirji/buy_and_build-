import { useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import {
  AccessibilityInfo,
  BackHandler,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dealSearch } from '@/features/estate/deals';
import { openSearch } from '@/features/estate/openSearch';
import { RefreshError } from '@/features/estate/RefreshError';
import { BlueHero } from '@/features/home/BlueHero';
import { CityPicker } from '@/features/home/CityPicker';
import { FeaturedHome } from '@/features/home/FeaturedHome';
import type { HomeDeal } from '@/features/home/homeDeals';
import { HomeDoors } from '@/features/home/HomeDoors';
import { HomeKinds } from '@/features/home/HomeKinds';
import { HomeLoading } from '@/features/home/HomeLoading';
import { HomeProjects } from '@/features/home/HomeProjects';
import { HomeProblem } from '@/features/home/HomeProblem';
import { NewNearYou } from '@/features/home/NewNearYou';
import { SectionTiles } from '@/features/home/SectionTiles';
import { SellCard } from '@/features/home/SellCard';
import { useCity } from '@/features/home/useCity';
import { useNewestHomes } from '@/features/home/useNewestHomes';
import { SectionHeader } from '@/features/navigation/SectionHeader';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { ScreenState } from '@/features/ui/ScreenState';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { usePageTop } from '@/lib/pageTop';
import { pageEdge, refreshColors } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { useKeyboardInset } from '@/lib/useKeyboardInset';

/** While the projects show, Android Back returns to Home's own view before it leaves the app. */
function useBackFromProjects(isProjects: boolean) {
  useFocusEffect(
    useCallback(() => {
      if (!isProjects) return;
      const back = BackHandler.addEventListener('hardwareBackPress', () => {
        router.setParams({ deal: undefined });
        return true;
      });
      return () => back.remove();
    }, [isProjects]),
  );
}

/**
 * Properties home: search, the newest home with a photo, what else is new and
 * the other ways in. The city is the one chosen and kept (`useCity`), or a
 * link's `city`; `deal=projects` shows the new projects in place of the homes.
 */
export default function Home() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const pageTop = usePageTop();
  const queryClient = useQueryClient();
  const tabSpace = useTabBarSpace();
  const { height: windowHeight } = useWindowDimensions();
  const params = useLocalSearchParams<{ deal?: string; city?: string }>();
  const { city, isReady, choose, places } = useCity(params.city);
  const cityName = city.name;
  // Wait for the city, so the homes are asked for once and for the right place.
  const homes = useNewestHomes(cityName, isReady);
  const isProjects = params.deal === 'projects';
  useBackFromProjects(isProjects);

  const [isPickingCity, setPickingCity] = useState(false);
  const [isScrolled, setScrolled] = useState(false);
  const [isRefreshing, setRefreshing] = useState(false);
  const [below, setBelow] = useState(0);
  const keyboard = useKeyboardInset(below);
  const page = useRef<ScrollView>(null);

  // The projects ask for themselves, so a failed homes search never hides them.
  const isLoading = !isReady || (!isProjects && homes.isLoading);
  const error = !isLoading && !isProjects ? homes.error : null;

  const retry = () => {
    if (places.isError) void places.refetch();
    void homes.refetch();
  };
  const refresh = async () => {
    setRefreshing(true);
    const projects = queryClient.refetchQueries({ queryKey: ['projects'], type: 'active' });
    await Promise.all([places.refetch(), homes.refetch(), projects]);
    setRefreshing(false);
  };
  const openDeal = (deal: HomeDeal) => {
    if (deal === 'projects') {
      router.setParams({ deal });
      page.current?.scrollTo({ y: pageTop, animated: false });
      return AccessibilityInfo.announceForAccessibility('New projects');
    }
    if (deal === 'buy' && isProjects) return router.setParams({ deal: undefined });
    const { purpose, filters } = dealSearch(deal, cityName);
    openSearch(purpose, filters);
  };
  const searchFor = (words: string) => {
    const { purpose, filters } = dealSearch('buy', cityName, words);
    openSearch(purpose, filters);
  };
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
  const hero = {
    title: 'Come and see it',
    detail: `The newest homes in ${cityName}`,
    onDeal: openDeal,
    onSearch: searchFor,
  };
  const elsewhere = (
    <>
      <View style={[styles.building, sides]}>
        <SectionTitle title="Building or repairing?" />
        <View style={styles.tiles}>
          <SectionTiles />
        </View>
      </View>
    </>
  );

  const content = () => {
    if (isLoading) return <HomeLoading />;
    if (error) {
      // Search asks the server itself, so it stays.
      return (
        <BlueHero {...hero} title={undefined} detail={undefined} selected="buy">
          <HomeDoors onDeal={openDeal} />
          <HomeProblem error={error} onRetry={retry} bottom={tabSpace} />
        </BlueHero>
      );
    }

    const { featured, others, refreshError } = homes;
    const stale =
      !isProjects && refreshError ? (
        <View style={sides}>
          <RefreshError message={refreshError.message} onRetry={retry} />
        </View>
      ) : null;
    if (!isProjects && !featured) {
      return (
        <>
          <BlueHero {...hero} selected="buy">
            {stale}
            <ScreenState
              kind="empty"
              title={`No homes in ${cityName} yet`}
              message="New homes show here as soon as they are listed."
              action={{ label: 'Browse properties', onPress: () => router.push('/discover') }}
              secondaryAction={{
                label: 'Choose another city',
                onPress: () => setPickingCity(true),
              }}
            />
          </BlueHero>
          <HomeDoors onDeal={openDeal} />
          <SellCard />
          {elsewhere}
        </>
      );
    }

    // A town with only rentals opens on one, so the chip says so.
    const shown = featured?.purpose === 'rent' ? 'rent' : 'buy';
    return (
      <>
        <BlueHero
          {...hero}
          {...(isProjects ? { title: undefined, detail: undefined } : null)}
          selected={isProjects ? 'projects' : shown}
        >
          {stale}
          {!isProjects && featured ? <FeaturedHome listing={featured} /> : null}
        </BlueHero>
        {isProjects ? (
          <HomeProjects cityName={cityName} onPickCity={() => setPickingCity(true)} />
        ) : null}
        {!isProjects && featured ? (
          <>
            <HomeDoors onDeal={openDeal} />
            <NewNearYou homes={others} />
          </>
        ) : null}
        <SellCard />
        <HomeKinds cityName={cityName} />
        {elsewhere}
      </>
    );
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        ref={page}
        style={{ backgroundColor: c.surface, marginBottom: keyboard }}
        onLayout={(event) => {
          // The height comes from the event: the measured one can be a layout behind.
          const end = event.nativeEvent.layout.height + keyboard;
          event.currentTarget.measureInWindow((_x, y) =>
            setBelow(Math.max(0, windowHeight - y - end)),
          );
        }}
        onScroll={(event) => setScrolled(event.nativeEvent.contentOffset.y > 8)}
        scrollEventThrottle={32}
        contentContainerStyle={[styles.page, { paddingBottom: error ? 0 : PAGE_END + tabSpace }]}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        scrollToOverflowEnabled
        refreshControl={
          <RefreshControl
            {...refreshColors}
            refreshing={isRefreshing}
            onRefresh={() => void refresh()}
            // Android draws under the status bar; iPhone insets the scroll view itself.
            progressViewOffset={process.env.EXPO_OS === 'android' ? insets.top : 0}
          />
        }
      >
        <SectionHeader
          section="properties"
          place={isReady ? cityName : null}
          onPickPlace={() => setPickingCity(true)}
        />
        {content()}
      </ScrollView>
      <StatusBarCover isShown={isScrolled} />

      <CityPicker
        isVisible={isPickingCity}
        chosen={city}
        onChoose={(next) => {
          setPickingCity(false);
          choose(next);
        }}
        onClose={() => setPickingCity(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { flexGrow: 1 },
  building: { paddingTop: 20 },
  tiles: { marginTop: 10 },
});
