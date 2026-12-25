import { useEffect, useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  FlatList,
  Image,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { pageTitle } from '@/features/estate/detail/detailModel';
import type { LabelledPhoto } from '@/features/estate/listingDisplay';
import { mediaPhotos, shareMessage } from '@/features/estate/listingPage';
import { PlanImage } from '@/features/estate/PlanImage';
import { PhotoThumbs, PlanThumbs } from '@/features/estate/ViewerThumbs';
import { useListing } from '@/features/estate/useListings';
import { projectPhotos, projectShareMessage } from '@/features/projects/projectPage';
import { useProject } from '@/features/projects/useProjects';
import { Icon } from '@/features/ui/Icon';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { PeakedPhotoTab } from '@/features/ui/PeakedPhotoTab';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { ScreenState } from '@/features/ui/ScreenState';
import { API_BASE_URL, ASSET_BASE_URL } from '@/lib/config';
import { colors, pageEdge, radius, shadows, textStyles } from '@/lib/theme';

const MAX_ZOOM = 3;
/** The white foot that runs up over a photo, and how far the count's house dips into it, as `PhotoTop` draws them. */
const LIP = 40;
const DIP = 14;
/** From the foot of the photo area to the top of the count's house: what stands over a photo there. */
const COVERED = LIP - DIP - 1 + 40 + DIP;
/** The photo area as drawn on a 412 by 915 frame. A plan's tinted one is 6 taller. */
const MEDIA = { width: 412, height: 915, photo: 560, plan: 566 };
/** A plan's white card: its side margin, its padding and the shape of the drawing in it. */
const PLAN = { side: 12, padding: 16, shape: 356 / 302, buttons: 56 };

const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

/**
 * The full-screen viewer of photos or floor plans (boards PhotoViewer and
 * FloorPlanView), a modal over the page it came from. Swipe between them, pinch
 * to zoom, or use Previous and Next: the buttons are for a screen reader and
 * one hand. With `project=1` the code is a new project's, not a home's.
 */
export default function PhotoViewer() {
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

  // The pager is drawn only once there are photos, so it opens on the one that was tapped.
  if (about && photos.length > 0) {
    return <Viewer {...about} photos={photos} start={Number(index) || 0} isPlans={isPlans} />;
  }
  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8, paddingBottom: insets.bottom }]}>
      <StatusBar style="dark" />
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
  /** Under the photo's name: the home or the project. */
  subtitle: string;
  shareLabel: string;
  message: string;
  photos: LabelledPhoto[];
  start: number;
  isPlans: boolean;
}

function Viewer({ subtitle, shareLabel, message, photos, start, isPlans }: ViewerProps) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const first = Math.min(Math.max(start, 0), photos.length - 1);
  const [current, setCurrent] = useState(first);
  const pages = useRef<FlatList<LabelledPhoto>>(null);
  const noun = isPlans ? 'floor plan' : 'photo';
  const drawn = isPlans ? MEDIA.plan : MEDIA.photo;
  const mediaHeight = Math.round(Math.min((width * drawn) / MEDIA.width, (height * drawn) / MEDIA.height));
  const title = isPlans ? `Plan ${current + 1} of ${photos.length}` : (photos[current]?.label ?? `Photo ${current + 1}`);

  // Pages are one window wide, so folding or unfolding leaves the old offset
  // pointing between photos or at a different one.
  const pagedWidth = useRef(width);
  useEffect(() => {
    if (pagedWidth.current === width) return;
    pagedWidth.current = width;
    pages.current?.scrollToIndex({ index: current, animated: false });
  }, [width, current]);

  const go = (next: number) => {
    const clamped = Math.min(Math.max(next, 0), photos.length - 1);
    setCurrent(clamped);
    pages.current?.scrollToIndex({ index: clamped, animated: true });
  };
  const share = () => void Share.share({ message });

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      <View style={{ height: mediaHeight, backgroundColor: isPlans ? colors.propertiesPale : colors.raised }}>
        <FlatList
          ref={pages}
          data={photos}
          horizontal
          pagingEnabled
          initialScrollIndex={first}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          keyExtractor={(photo) => photo.uri}
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(event) => setCurrent(Math.round(event.nativeEvent.contentOffset.x / width))}
          renderItem={({ item, index: i }) => {
            const said = `${isPlans ? 'Floor plan' : 'Photo'} ${i + 1} of ${photos.length}`;
            return (
              // Pinch to zoom: the system scroll view does it on iPhone.
              <ScrollView keyboardShouldPersistTaps="handled" style={{ width, height: mediaHeight }} maximumZoomScale={MAX_ZOOM} centerContent>
                {isPlans ? (
                  <PlanCard uri={item.uri} said={said} height={mediaHeight} />
                ) : (
                  <FullPhoto uri={item.uri} said={item.label ? `${item.label}, ${said}` : said} width={width} height={mediaHeight} />
                )}
              </ScrollView>
            );
          }}
        />
        {isPlans ? null : <ClockFade height={insets.top + 24} />}
        <View style={[styles.top, { top: insets.top + 8, left: 16 + insets.left, right: 16 + insets.right }]}>
          <RoundIconButton icon="close" label={`Close ${noun}s`} onPress={close} />
          <RoundIconButton icon="share" label={shareLabel} onPress={share} />
        </View>
        {isPlans ? null : (
          <>
            <View style={styles.lip} />
            <View style={[styles.count, { left: insets.left }]} accessibilityLiveRegion="polite">
              <PeakedPhotoTab label={`${current + 1} of ${photos.length}`} dip={DIP} />
            </View>
          </>
        )}
      </View>

      <ScrollView
        contentContainerStyle={{ paddingTop: isPlans ? 24 : 8, paddingBottom: insets.bottom + 32 }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.about, { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right }]}>
          <View collapsable={false} style={styles.words} accessibilityLiveRegion={isPlans ? 'polite' : 'none'}>
            <Text style={[textStyles.title, { color: colors.ink }]} accessibilityRole="header">
              {title}
            </Text>
            <Text style={[textStyles.bodySmall, { color: colors.muted }]}>{subtitle}</Text>
          </View>
          <Step icon="chevronLeft" label={`Previous ${noun}`} onPress={() => go(current - 1)} isDisabled={current === 0} isSmall={isPlans} />
          <Step icon="chevronRight" label={`Next ${noun}`} onPress={() => go(current + 1)} isDisabled={current >= photos.length - 1} isSmall={isPlans} />
        </View>
        {isPlans ? (
          <PlanThumbs plans={photos} current={current} onPick={go} />
        ) : (
          <PhotoThumbs photos={photos} current={current} onPick={go} />
        )}
      </ScrollView>
    </View>
  );
}

/** The clock and battery are dark: over a night photo they need light behind them, as `PhotoTop` draws it. */
function ClockFade({ height }: { height: number }) {
  return (
    <View style={[styles.fade, { height }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="viewer-clock" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.page} stopOpacity={0.9} />
            <Stop offset="0.5" stopColor={colors.page} stopOpacity={0.75} />
            <Stop offset="1" stopColor={colors.page} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#viewer-clock)" />
      </Svg>
    </View>
  );
}

/** The design fills the frame, which trims a photo's edges, so a tap shows all of it, clear of the foot. */
function FullPhoto({ uri, said, width, height }: { uri: string; said: string; width: number; height: number }) {
  const [isWhole, setWhole] = useState(false);
  return (
    <Pressable
      onPress={() => setWhole((whole) => !whole)}
      accessibilityRole="imagebutton"
      accessibilityLabel={said}
      accessibilityHint={isWhole ? 'Fills the screen’s width' : 'Shows the whole photo'}
      style={{ height }}
    >
      <Image source={{ uri }} style={{ width, height: isWhole ? height - COVERED : height }} resizeMode={isWhole ? 'contain' : 'cover'} />
    </Pressable>
  );
}

/** A plan on its white card, whole, in the middle of the room below the buttons. */
function PlanCard({ uri, said, height }: { uri: string; said: string; height: number }) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const top = insets.top + PLAN.buttons;
  // As wide as drawn, and never taller than the room: a wide, short window would cut the plan off.
  const drawing = Math.min((width - 2 * (PLAN.side + PLAN.padding)) / PLAN.shape, height - top - 2 * PLAN.padding - PLAN.side);
  return (
    <View style={[styles.planPage, { height, paddingTop: top }]}>
      <View style={styles.planCard}>
        <PlanImage uri={uri} style={[styles.planDrawing, { height: drawing }]} label={said} isLarge />
      </View>
    </View>
  );
}

interface StepProps {
  icon: 'chevronLeft' | 'chevronRight';
  label: string;
  onPress: () => void;
  isDisabled: boolean;
  isSmall: boolean;
}

/** Previous or Next: a large blue square, grey at an end. */
function Step({ icon, label, onPress, isDisabled, isSmall }: StepProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled }}
      style={({ pressed }) => [
        styles.step,
        isSmall && styles.stepSmall,
        { backgroundColor: isDisabled ? colors.raised : colors.properties },
        pressed && styles.pressed,
      ]}
    >
      <Icon name={icon} size={isSmall ? 26 : 28} color={isDisabled ? colors.muted : colors.ink} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.page },
  emptyBar: { alignItems: 'flex-start' },
  loading: { padding: pageEdge },
  fade: { position: 'absolute', top: 0, left: 0, right: 0, pointerEvents: 'none' },
  top: { position: 'absolute', flexDirection: 'row', justifyContent: 'space-between', pointerEvents: 'box-none' },
  lip: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: -1,
    height: LIP,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    backgroundColor: colors.page,
    pointerEvents: 'none',
  },
  count: { position: 'absolute', right: 0, bottom: LIP - DIP - 1, height: 0, pointerEvents: 'none' },
  planPage: { justifyContent: 'center', paddingHorizontal: PLAN.side },
  planCard: { padding: PLAN.padding, borderRadius: radius.card, borderCurve: 'continuous', backgroundColor: colors.page, boxShadow: shadows.card },
  planDrawing: { width: '100%' },
  about: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  words: { flex: 1 },
  step: { width: 60, height: 60, borderRadius: radius.card, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  stepSmall: { width: 56, height: 56, borderRadius: radius.tile },
  pressed: { transform: [{ scale: 0.97 }] },
});
