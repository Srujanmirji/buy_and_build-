import { useEffect, useRef, useState, type ReactNode } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { FlatList, Image, Pressable, ScrollView, Share, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { pageTitle } from '@/features/estate/detail/detailModel';
import { ContactButton, useCanContact } from '@/features/estate/detail/MediaFoot';
import type { LabelledPhoto } from '@/features/estate/listingDisplay';
import { mediaPhotos, shareMessage } from '@/features/estate/listingPage';
import { PlanImage } from '@/features/estate/PlanImage';
import { PhotoThumbs } from '@/features/estate/ViewerThumbs';
import { useListing } from '@/features/estate/useListings';
import { projectPhotos, projectShareMessage } from '@/features/projects/projectPage';
import { useProject } from '@/features/projects/useProjects';
import { Chip } from '@/features/ui/Chip';
import { Icon, type IconName } from '@/features/ui/Icon';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { ScreenState } from '@/features/ui/ScreenState';
import { API_BASE_URL, ASSET_BASE_URL } from '@/lib/config';
import { useReduceMotion } from '@/lib/motion';
import { minTouch, pageEdge, textStyles } from '@/lib/theme';
import { SchemeContext, useColors } from '@/lib/useColors';

/** Where the − and + buttons stop; pinching goes as far. */
const ZOOMS = [1, 1.5, 2, 3];
const MAX_ZOOM = 3;

const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

/**
 * The full-screen viewer of photos or floor plans (boards PhotoViewer and
 * FloorPlanView), a modal over the page it came from. Swipe between them, pinch
 * to zoom, or use Previous and Next: the buttons are for a screen reader and
 * one hand. With `project=1` the code is a new project's, not a home's.
 */
export default function PhotoViewer() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { code, index, plans, project } = useLocalSearchParams<{ code: string; index?: string; plans?: string; project?: string }>();
  const isPlans = plans === '1';
  const isProject = project === '1';
  const noun = isPlans ? 'floor plan' : 'photo';
  // An empty code asks for nothing, so only one of the two is read.
  const home = useListing(isProject ? '' : (code ?? ''));
  const build = useProject(isProject ? (code ?? '') : '');
  const source = isProject ? build : home;
  const photos = build.data
    ? projectPhotos(build.data.media, isPlans ? 'floor_plan' : 'photo', API_BASE_URL)
    : home.data
      ? mediaPhotos(home.data, API_BASE_URL, isPlans)
      : [];
  const about = build.data
    ? { subtitle: build.data.name, shareLabel: 'Share this project', message: projectShareMessage(build.data, ASSET_BASE_URL) }
    : home.data
      ? { subtitle: pageTitle(home.data), shareLabel: 'Share this property', message: shareMessage(home.data, ASSET_BASE_URL) }
      : null;

  const canContact = useCanContact(home.data);

  // The pager is drawn only once there are photos, so it opens on the one that was tapped.
  if (about && photos.length > 0) {
    return (
      // Near-black in both themes, so it always wears the light theme's black and white.
      <SchemeContext.Provider value="light">
        <Viewer
          {...about}
          photos={photos}
          start={Number(index) || 0}
          isPlans={isPlans}
          foot={home.data && canContact ? <ContactButton listing={home.data} /> : null}
        />
      </SchemeContext.Provider>
    );
  }
  return (
    <View style={[styles.screen, { backgroundColor: c.surface, paddingTop: insets.top + 8, paddingBottom: insets.bottom }]}>
      <StatusBar style="auto" />
      <View style={[styles.emptyBar, { paddingLeft: 8 + insets.left }]}>
        <RoundIconButton icon="close" label={`Close ${noun}s`} onPress={close} variant="plain" />
      </View>
      {source.isPending ? (
        <View style={styles.loading}>
          <LoadingSkeleton label={`Loading ${noun}s`} variant="full" count={1} />
        </View>
      ) : (
        <ScreenState
          kind={source.isError ? 'error' : 'empty'}
          title={source.isError ? `Couldn't load ${noun}s` : `No ${noun}s yet`}
          message={
            source.isError
              ? 'Check your connection, then try again.'
              : isProject
                ? `The builder hasn’t added ${noun}s for this project.`
                : `The owner hasn’t added ${noun}s for this home.`
          }
          action={source.isError ? { label: 'Try again', onPress: () => void source.refetch() } : undefined}
        />
      )}
    </View>
  );
}

interface ViewerProps {
  /** The home or the project, under the count of a photo with no name. */
  subtitle: string;
  shareLabel: string;
  message: string;
  photos: LabelledPhoto[];
  start: number;
  isPlans: boolean;
  /** The way to the poster. */
  foot: ReactNode;
}

function Viewer({ subtitle, shareLabel, message, photos, start, isPlans, foot }: ViewerProps) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isReduced = useReduceMotion();
  const first = Math.min(Math.max(start, 0), photos.length - 1);
  const [current, setCurrent] = useState(first);
  const [height, setHeight] = useState(0);
  const [zoom, setZoom] = useState(0);
  const pages = useRef<FlatList<LabelledPhoto>>(null);
  const noun = isPlans ? 'floor plan' : 'photo';
  const count = isPlans ? `Plan ${current + 1} of ${photos.length}` : `${current + 1} of ${photos.length}`;

  // Pages are one window wide, so folding or unfolding leaves the old offset
  // pointing between photos or at a different one.
  const pagedWidth = useRef(width);
  useEffect(() => {
    if (pagedWidth.current === width) return;
    pagedWidth.current = width;
    pages.current?.scrollToIndex({ index: current, animated: false });
  }, [width, current]);

  const show = (next: number) => {
    setCurrent(next);
    setZoom(0);
  };
  const go = (next: number) => {
    const clamped = Math.min(Math.max(next, 0), photos.length - 1);
    show(clamped);
    pages.current?.scrollToIndex({ index: clamped, animated: !isReduced });
  };

  return (
    <View style={[styles.screen, { backgroundColor: c.ink, paddingTop: insets.top }]}>
      <StatusBar style="light" />
      <View style={[styles.top, { paddingLeft: 4 + insets.left, paddingRight: 4 + insets.right }]}>
        <BarButton icon="close" label={`Close ${noun}s`} onPress={close} />
        <View style={styles.words} collapsable={false} accessible accessibilityRole="header" accessibilityLiveRegion="polite">
          <Text style={[textStyles.heading, styles.centred, { color: c.onInk }]}>{count}</Text>
          <Text style={[textStyles.note, styles.centred, { color: c.onInk }]}>{(isPlans ? null : photos[current]?.label) ?? subtitle}</Text>
        </View>
        <BarButton icon="share" label={shareLabel} onPress={() => void Share.share({ message })} />
      </View>
      {isPlans && photos.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pills} contentContainerStyle={styles.pillRow}>
          {photos.map((plan, i) => (
            <Chip key={plan.uri} role="radio" label={`Plan ${i + 1}`} isSelected={i === current} onPress={() => go(i)} />
          ))}
        </ScrollView>
      ) : null}

      <View
        style={[styles.media, { backgroundColor: isPlans ? c.page : c.ink }]}
        onLayout={({ nativeEvent }) => setHeight(Math.round(nativeEvent.layout.height))}
      >
        {height > 0 ? (
          <FlatList
            ref={pages}
            data={photos}
            extraData={zoom}
            horizontal
            pagingEnabled
            // A drag over an enlarged plan moves the plan, not the page.
            scrollEnabled={zoom === 0}
            initialScrollIndex={first}
            getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
            keyExtractor={(photo) => photo.uri}
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(event) => show(Math.round(event.nativeEvent.contentOffset.x / width))}
            renderItem={({ item, index: i }) => {
              const said = `${isPlans ? 'Floor plan' : 'Photo'} ${i + 1} of ${photos.length}`;
              if (isPlans) {
                return <Plan uri={item.uri} said={said} width={width} height={height} zoom={i === current ? (ZOOMS[zoom] ?? 1) : 1} />;
              }
              return (
                // Pinch to zoom: the system scroll view does it on iPhone.
                <ScrollView keyboardShouldPersistTaps="handled" style={{ width, height }} maximumZoomScale={MAX_ZOOM} centerContent>
                  <FullPhoto uri={item.uri} said={item.label ? `${item.label}, ${said}` : said} width={width} height={height} />
                </ScrollView>
              );
            }}
          />
        ) : null}
        {isPlans || photos.length < 2 ? null : (
          <View style={[styles.steps, { left: 12 + insets.left, right: 12 + insets.right }]}>
            <Step icon="chevronLeft" label="Previous photo" onPress={() => go(current - 1)} isDisabled={current === 0} />
            <Step icon="chevronRight" label="Next photo" onPress={() => go(current + 1)} isDisabled={current >= photos.length - 1} />
          </View>
        )}
      </View>

      <View style={[styles.foot, { paddingBottom: insets.bottom + 20 }]}>
        {isPlans ? (
          <View style={styles.zoom}>
            <Text style={[textStyles.body, styles.words, { color: c.onInk }]}>
              {process.env.EXPO_OS === 'ios' ? 'Pinch to zoom' : 'Make it larger'}
            </Text>
            <Step icon="minus" label="Make the plan smaller" onPress={() => setZoom(zoom - 1)} isDisabled={zoom === 0} />
            <Step icon="plus" label="Make the plan larger" onPress={() => setZoom(zoom + 1)} isDisabled={zoom === ZOOMS.length - 1} />
          </View>
        ) : photos.length > 1 ? (
          <PhotoThumbs photos={photos} current={current} onPick={go} isOnDark />
        ) : null}
        {foot ? <View style={{ paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right }}>{foot}</View> : null}
      </View>
    </View>
  );
}

function BarButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.barButton, pressed && styles.pressed]}
    >
      <Icon name={icon} size={23} color={c.onInk} />
    </Pressable>
  );
}

/** The photo fills the space, which trims its edges, so a tap shows all of it. */
function FullPhoto({ uri, said, width, height }: { uri: string; said: string; width: number; height: number }) {
  const [isWhole, setWhole] = useState(false);
  return (
    <Pressable
      onPress={() => setWhole((whole) => !whole)}
      accessibilityRole="imagebutton"
      accessibilityLabel={said}
      accessibilityHint={isWhole ? 'Fills the screen' : 'Shows the whole photo'}
      style={{ height }}
    >
      <Image source={{ uri }} style={{ width, height }} resizeMode={isWhole ? 'contain' : 'cover'} />
    </Pressable>
  );
}

/** A plan, whole on white. Enlarged, it is drawn larger than its window and dragged both ways. */
function Plan({ uri, said, width, height, zoom }: { uri: string; said: string; width: number; height: number; zoom: number }) {
  const down = useRef<ScrollView>(null);
  const across = useRef<ScrollView>(null);
  // It grows from its middle, where the drawing is, not from its top corner.
  const showMiddle = () => {
    down.current?.scrollTo({ y: (height * (zoom - 1)) / 2, animated: false });
    across.current?.scrollTo({ x: (width * (zoom - 1)) / 2, animated: false });
  };
  return (
    <ScrollView
      ref={down}
      onContentSizeChange={showMiddle}
      style={{ width, height }}
      maximumZoomScale={zoom === 1 ? MAX_ZOOM : 1}
      centerContent
      nestedScrollEnabled
    >
      <ScrollView ref={across} horizontal scrollEnabled={zoom > 1} nestedScrollEnabled>
        <View style={[styles.plan, { width: width * zoom, height: height * zoom }]}>
          <PlanImage uri={uri} style={styles.words} label={said} isLarge />
        </View>
      </ScrollView>
    </ScrollView>
  );
}

/** A round white button; one that has nowhere to go fades. */
function Step({ icon, label, onPress, isDisabled }: { icon: IconName; label: string; onPress: () => void; isDisabled: boolean }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled }}
      style={({ pressed }) => [styles.step, { backgroundColor: c.page }, isDisabled && styles.disabled, pressed && styles.pressed]}
    >
      <Icon name={icon} size={22} color={c.ink} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  emptyBar: { alignItems: 'flex-start' },
  loading: { padding: pageEdge },
  top: { minHeight: 64, flexDirection: 'row', alignItems: 'center' },
  barButton: { width: minTouch, height: minTouch, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1 },
  centred: { textAlign: 'center' },
  pills: { flexGrow: 0, marginBottom: 12 },
  pillRow: { gap: 8, paddingHorizontal: pageEdge },
  media: { flex: 1, justifyContent: 'center', overflow: 'hidden' },
  steps: { position: 'absolute', flexDirection: 'row', justifyContent: 'space-between', pointerEvents: 'box-none' },
  plan: { padding: pageEdge },
  foot: { paddingTop: 16, gap: 18 },
  zoom: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: pageEdge },
  step: { width: minTouch, height: minTouch, borderRadius: minTouch / 2, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.7 },
});
