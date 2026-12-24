import { useEffect, useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { FlatList, Image, Pressable, ScrollView, Share, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PublicListing } from '@buybuild/contracts/types';
import { mediaUrls, shareMessage } from '@/features/estate/listingPage';
import { useListing } from '@/features/estate/useListings';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { Photo } from '@/features/ui/Photo';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { ScreenState } from '@/features/ui/ScreenState';
import { API_BASE_URL, ASSET_BASE_URL } from '@/lib/config';
import { colors, pageEdge, radius, textStyles } from '@/lib/theme';

const THUMB = 64;
/** Five thumbs fill the design's row from margin to margin. */
const THUMB_GAP = 13;
const MAX_ZOOM = 3;
/** The design's photo, on its 412 x 915 frame. */
const PHOTO_SHAPE = 400 / 412;
const PHOTO_SHARE = 400 / 915;

const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

/**
 * The full-screen photo viewer, a modal over the page it came from. Swipe
 * between photos, pinch to zoom, or use Previous and Next: the buttons are for
 * a screen reader and one hand.
 */
export default function PhotoViewer() {
  const { code, index, plans } = useLocalSearchParams<{ code: string; index?: string; plans?: string }>();
  const isPlans = plans === '1';
  const noun = isPlans ? 'floor plan' : 'photo';
  const listing = useListing(code ?? '');
  const photos = listing.data ? mediaUrls(listing.data, API_BASE_URL, isPlans) : [];

  // The pager is drawn only once there are photos, so it opens on the one that was tapped.
  if (listing.data && photos.length > 0) {
    return <Pager listing={listing.data} photos={photos} start={Number(index) || 0} isPlans={isPlans} />;
  }
  return (
    <Frame title="" noun={noun}>
      {listing.isPending ? (
        <View style={styles.loading}>
          <LoadingSkeleton label={`Loading ${noun}s`} variant="full" count={1} />
        </View>
      ) : (
        <ScreenState
          kind={listing.isError ? 'error' : 'empty'}
          title={listing.isError ? `Couldn't load ${noun}s` : `No ${noun}s yet`}
          message={listing.isError ? 'Check your connection, then try again.' : `The owner hasn’t added ${noun}s for this home.`}
          action={listing.isError ? { label: 'Try again', onPress: () => void listing.refetch() } : undefined}
        />
      )}
    </Frame>
  );
}

function Frame({ title, noun, onShare, children }: { title: string; noun: string; onShare?: () => void; children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8, paddingBottom: insets.bottom }]}>
      <StatusBar style="light" />
      <View style={[styles.bar, { paddingLeft: 8 + insets.left, paddingRight: 8 + insets.right }]}>
        <RoundIconButton icon="close" label={`Close ${noun}s`} onPress={close} variant="plain" />
        <Text style={[textStyles.heading, styles.count, { color: colors.ink }]} accessibilityRole="header" accessibilityLiveRegion="polite">
          {title}
        </Text>
        {onShare ? <RoundIconButton icon="share" label={`Share this ${noun}`} onPress={onShare} variant="plain" /> : <View style={styles.noShare} />}
      </View>
      {children}
    </View>
  );
}

function Pager({ listing, photos, start, isPlans }: { listing: PublicListing; photos: string[]; start: number; isPlans: boolean }) {
  const { width, height } = useWindowDimensions();
  const first = Math.min(Math.max(start, 0), photos.length - 1);
  const [current, setCurrent] = useState(first);
  const [isWhole, setWhole] = useState(false);
  const pages = useRef<FlatList<string>>(null);
  const strip = useRef<ScrollView>(null);
  const noun = isPlans ? 'Floor plan' : 'Photo';
  const photoHeight = Math.round(Math.min(width * PHOTO_SHAPE, height * PHOTO_SHARE));

  // Pages are one window wide, so folding or unfolding leaves the old offset
  // pointing between photos or at a different one.
  const pagedWidth = useRef(width);
  useEffect(() => {
    if (pagedWidth.current === width) return;
    pagedWidth.current = width;
    pages.current?.scrollToIndex({ index: current, animated: false });
  }, [width, current]);

  // Keep the current thumb in the middle of the strip, or as near as its ends allow.
  const thumbStart = pageEdge + current * (THUMB + THUMB_GAP);
  const stripWidth = 2 * pageEdge + photos.length * (THUMB + THUMB_GAP) - THUMB_GAP;
  const stripX = Math.max(0, Math.min(thumbStart - (width - THUMB) / 2, stripWidth - width));
  useEffect(() => {
    strip.current?.scrollTo({ x: stripX, animated: false });
  }, [current, stripX]);

  const go = (next: number) => {
    const clamped = Math.min(Math.max(next, 0), photos.length - 1);
    setCurrent(clamped);
    pages.current?.scrollToIndex({ index: clamped, animated: true });
  };
  const share = () => {
    // iPhone attaches the photo from `url`; Android shares only the message, so the link is in it.
    void Share.share({ url: photos[current], message: shareMessage(listing, ASSET_BASE_URL) });
  };

  return (
    <Frame title={`${current + 1} of ${photos.length}`} noun={noun.toLowerCase()} onShare={share}>
      {/* The gaps share out what a shorter or taller phone leaves, in the design's proportions. */}
      <View style={styles.gapAbove} />
      <FlatList
        ref={pages}
        data={photos}
        horizontal
        pagingEnabled
        initialScrollIndex={first}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        keyExtractor={(uri) => uri}
        extraData={isWhole}
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(event) => setCurrent(Math.round(event.nativeEvent.contentOffset.x / width))}
        style={[styles.pages, { height: photoHeight }]}
        renderItem={({ item, index: i }) => (
          // Pinch to zoom: the system scroll view does it on iPhone.
          <ScrollView keyboardShouldPersistTaps="handled" style={{ width, height: photoHeight }} maximumZoomScale={MAX_ZOOM} centerContent>
            {isPlans ? (
              <Image
                source={{ uri: item }}
                style={{ width, height: photoHeight }}
                resizeMode="contain"
                accessible
                accessibilityRole="image"
                accessibilityLabel={`${noun} ${i + 1} of ${photos.length}`}
              />
            ) : (
              // The design fills the frame, which trims a photo's edges, so a tap shows all of it.
              <Pressable
                onPress={() => setWhole((whole) => !whole)}
                accessibilityRole="imagebutton"
                accessibilityLabel={`${noun} ${i + 1} of ${photos.length}`}
                accessibilityHint={isWhole ? 'Fills the screen’s width' : 'Shows the whole photo'}
              >
                <Image source={{ uri: item }} style={{ width, height: photoHeight }} resizeMode={isWhole ? 'contain' : 'cover'} />
              </Pressable>
            )}
          </ScrollView>
        )}
      />

      <View style={styles.steps}>
        <RoundIconButton icon="chevronLeft" label={`Previous ${noun.toLowerCase()}`} onPress={() => go(current - 1)} variant="viewer" isDisabled={current === 0} />
        <RoundIconButton icon="chevronRight" label={`Next ${noun.toLowerCase()}`} onPress={() => go(current + 1)} variant="viewer" isDisabled={current >= photos.length - 1} />
      </View>

      <View style={styles.gapBelow} />
      <ScrollView
        ref={strip}
        // The first scroll has to wait until the thumbs are laid out.
        onContentSizeChange={() => strip.current?.scrollTo({ x: stripX, animated: false })}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.strip}
        contentContainerStyle={styles.thumbs}
        accessibilityLabel={`All ${noun.toLowerCase()}s`}
      >
        {photos.map((uri, i) => (
          <Pressable
            key={uri}
            onPress={() => go(i)}
            accessibilityRole="button"
            accessibilityLabel={`${noun} ${i + 1} of ${photos.length}`}
            accessibilityState={{ selected: i === current }}
            style={[styles.thumb, i !== current && styles.thumbOff]}
          >
            <Photo source={uri} />
          </Pressable>
        ))}
      </ScrollView>
      <View style={styles.gapEnd} />
    </Frame>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.page },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  count: { flexShrink: 1, textAlign: 'center' },
  noShare: { width: 48 },
  loading: { padding: pageEdge },
  gapAbove: { flex: 88 },
  gapBelow: { flex: 112 },
  gapEnd: { flex: 79 },
  pages: { flexGrow: 0, flexShrink: 0 },
  steps: { marginTop: 28, flexDirection: 'row', justifyContent: 'center', gap: 16 },
  strip: { flexGrow: 0, flexShrink: 0 },
  thumbs: { gap: THUMB_GAP, paddingHorizontal: pageEdge },
  thumb: { width: THUMB, height: THUMB, borderRadius: radius.control, overflow: 'hidden' },
  thumbOff: { opacity: 0.5 },
});
