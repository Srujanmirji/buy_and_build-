import { useEffect, useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { FlatList, Image, Pressable, ScrollView, Share, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { mediaUrls, shareMessage } from '@/features/estate/listingPage';
import { useListing } from '@/features/estate/useListings';
import { Icon, type IconName } from '@/features/ui/Icon';
import { API_BASE_URL, ASSET_BASE_URL } from '@/lib/config';
import { minTouch, textStyles } from '@/lib/theme';

/** Black in both themes so photos read true (screen 6); these are not theme colours. */
const VIEWER = { ground: '#000000', ink: '#FFFFFF', muted: '#C9D3DA', control: 'rgba(255, 255, 255, 0.16)', thumb: '#FF8A4C' };
const THUMB = 56;
const MAX_ZOOM = 3;
const EDGE = 16;

/**
 * The full-screen photo viewer (screen 6), a modal over the tab bar, the one
 * place the HIG allows covering it. Swipe between photos, pinch to zoom, or
 * use Previous and Next: the buttons are for VoiceOver and one hand.
 */
export default function PhotoViewer() {
  const { code, index, plans } = useLocalSearchParams<{ code: string; index?: string; plans?: string }>();
  const noun = plans === '1' ? 'Floor plan' : 'Photo';
  const listing = useListing(code ?? '');
  const photos = listing.data ? mediaUrls(listing.data, API_BASE_URL, plans === '1') : [];
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const start = Math.min(Math.max(Number(index) || 0, 0), Math.max(photos.length - 1, 0));
  const [current, setCurrent] = useState(start);
  const pages = useRef<FlatList<string>>(null);

  // Pages are one window wide, so folding or unfolding leaves the old offset
  // pointing between photos or at a different one.
  const pagedWidth = useRef(width);
  useEffect(() => {
    if (pagedWidth.current === width) return;
    pagedWidth.current = width;
    if (photos.length > 0) pages.current?.scrollToIndex({ index: current, animated: false });
  }, [width, current, photos.length]);

  const go = (next: number) => {
    const clamped = Math.min(Math.max(next, 0), photos.length - 1);
    setCurrent(clamped);
    pages.current?.scrollToIndex({ index: clamped, animated: true });
  };
  const share = () => {
    const uri = photos[current];
    // iPhone attaches the photo from `url`; Android shares only the message, so the link is in it.
    if (uri && listing.data) void Share.share({ url: uri, message: shareMessage(listing.data, ASSET_BASE_URL) });
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <StatusBar style="light" />
      <View style={[styles.bar, { paddingLeft: EDGE + insets.left, paddingRight: EDGE + insets.right }]}>
        <Round icon="close" label={`Close ${noun.toLowerCase()}s`} onPress={() => router.back()} />
        <Text style={[textStyles.headline, { color: VIEWER.ink }]} accessibilityLiveRegion="polite">
          {photos.length > 0 ? `${current + 1} of ${photos.length}` : ''}
        </Text>
        <Round icon="share" label="Share this photo" onPress={share} />
      </View>

      <FlatList
        ref={pages}
        data={photos}
        horizontal
        pagingEnabled
        initialScrollIndex={start}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        keyExtractor={(uri) => uri}
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(event) => setCurrent(Math.round(event.nativeEvent.contentOffset.x / width))}
        renderItem={({ item, index: i }) => (
          // Pinch to zoom: the system scroll view does it on iPhone.
          <ScrollView style={{ width }} contentContainerStyle={styles.page} maximumZoomScale={MAX_ZOOM} centerContent>
            <Image
              source={{ uri: item }}
              style={{ width, height: height * 0.6 }}
              resizeMode="contain"
              accessibilityLabel={`${noun} ${i + 1} of ${photos.length}`}
            />
          </ScrollView>
        )}
      />

      <View style={styles.steps}>
        <Round icon="chevronLeft" label={`Previous ${noun.toLowerCase()}`} onPress={() => go(current - 1)} isDisabled={current === 0} />
        <Round icon="chevronRight" label={`Next ${noun.toLowerCase()}`} onPress={() => go(current + 1)} isDisabled={current >= photos.length - 1} />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbs} accessibilityLabel={`All ${noun.toLowerCase()}s`}>
        {photos.map((uri, i) => (
          <Pressable
            key={uri}
            onPress={() => go(i)}
            accessibilityRole="button"
            accessibilityLabel={`${noun} ${i + 1} of ${photos.length}`}
            accessibilityState={{ selected: i === current }}
            style={[styles.thumb, i === current ? styles.thumbOn : styles.thumbOff]}
          >
            <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

function Round({ icon, label, onPress, isDisabled = false }: { icon: IconName; label: string; onPress: () => void; isDisabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled }}
      style={[styles.round, isDisabled && styles.disabled]}
    >
      <Icon name={icon} size={20} color={VIEWER.ink} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: VIEWER.ground },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 },
  page: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  steps: { flexDirection: 'row', justifyContent: 'center', gap: 16, paddingVertical: 12 },
  round: {
    width: minTouch,
    height: minTouch,
    borderRadius: minTouch / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: VIEWER.control,
  },
  disabled: { opacity: 0.35 },
  thumbs: { gap: 10, paddingHorizontal: 16, paddingVertical: 6 },
  thumb: { width: THUMB, height: THUMB, borderRadius: 8, overflow: 'hidden' },
  thumbOn: { borderWidth: 2, borderColor: VIEWER.thumb },
  thumbOff: { opacity: 0.55 },
});
