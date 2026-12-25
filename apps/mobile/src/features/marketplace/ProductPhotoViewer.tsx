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
import type { Sku } from '@buybuild/contracts/types';
import { groupByProduct } from '@/features/catalogue/grouping';
import { useProduct } from '@/features/catalogue/useCatalogue';
import { PhotoThumbs } from '@/features/estate/ViewerThumbs';
import { Icon, type IconName } from '@/features/ui/Icon';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { PeakedPhotoTab } from '@/features/ui/PeakedPhotoTab';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { ScreenState } from '@/features/ui/ScreenState';
import { ASSET_BASE_URL } from '@/lib/config';
import { useReduceMotion } from '@/lib/motion';
import { colors, pageEdge, radius, scale, textStyles } from '@/lib/theme';
import { productPhotos } from './productPhotos';
import { packOf, priceWords, productShareMessage } from './productWords';

const MAX_ZOOM = 3;
/** The white foot under the photo and how far the count's house dips into it, as the property viewer. */
const LIP = 40;
const DIP = 14;
/** The photo area as drawn on a 412 by 915 frame. */
const MEDIA = { width: 412, height: 915, photo: 594 };
const THUMB = { width: 98 * scale, chosen: 156 * scale, height: 132 };

const close = () => (router.canGoBack() ? router.back() : router.replace('/materials'));

/**
 * A product's photos, full screen (board ProductPhotos), a modal over its page.
 * Swipe between them, pinch to zoom, tap to fill, or use Previous and Next.
 */
export function ProductPhotoViewer() {
  const insets = useSafeAreaInsets();
  const { code, index } = useLocalSearchParams<{ code: string; index?: string }>();
  const { data, error, isPending, refetch } = useProduct(code);
  const product = data ? groupByProduct(data)[0]?.product : undefined;
  const photos = product ? productPhotos(product, ASSET_BASE_URL) : [];

  // The pager is drawn only once there are photos, so it opens on the one that was tapped.
  if (product && photos.length > 0) {
    return <Viewer product={product} photos={photos} start={Number(index) || 0} />;
  }
  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8, paddingBottom: insets.bottom }]}>
      <StatusBar style="dark" />
      <View style={[styles.emptyBar, { paddingLeft: 8 + insets.left }]}>
        <RoundIconButton icon="close" label="Close photos" onPress={close} variant="plain" />
      </View>
      {isPending ? (
        <View style={styles.loading}>
          <LoadingSkeleton label="Loading photos" variant="full" count={1} />
        </View>
      ) : (
        <ScreenState
          kind={error ? 'error' : 'empty'}
          tone="materials"
          title={error ? 'Couldn’t load photos' : 'No photos yet'}
          message={error ? error.message : 'There is no photo of this product.'}
          action={error ? { label: 'Try again', onPress: () => void refetch() } : undefined}
        />
      )}
    </View>
  );
}

function Viewer({ product, photos, start }: { product: Sku; photos: string[]; start: number }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isReduced = useReduceMotion();
  const first = Math.min(Math.max(start, 0), photos.length - 1);
  const [current, setCurrent] = useState(first);
  const pages = useRef<FlatList<string>>(null);
  const mediaHeight = Math.round(
    Math.min((width * MEDIA.photo) / MEDIA.width, (height * MEDIA.photo) / MEDIA.height),
  );

  // Pages are one window wide, so folding or unfolding leaves the old offset between two photos.
  const pagedWidth = useRef(width);
  useEffect(() => {
    if (pagedWidth.current === width) return;
    pagedWidth.current = width;
    pages.current?.scrollToIndex({ index: current, animated: false });
  }, [width, current]);

  const go = (next: number) => {
    const clamped = Math.min(Math.max(next, 0), photos.length - 1);
    setCurrent(clamped);
    pages.current?.scrollToIndex({ index: clamped, animated: !isReduced });
  };
  const share = () =>
    void Share.share({
      message: productShareMessage(product.name, product.skuCode, ASSET_BASE_URL),
    }).catch(() => undefined);
  const price = product.priceRange
    ? priceWords(product.priceRange, product.unit, packOf(product.unit, product.specification))
    : null;

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      <View style={{ height: mediaHeight, backgroundColor: colors.productPlate }}>
        <FlatList
          ref={pages}
          data={photos}
          horizontal
          pagingEnabled
          initialScrollIndex={first}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          keyExtractor={(uri) => uri}
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(event) =>
            setCurrent(Math.round(event.nativeEvent.contentOffset.x / width))
          }
          renderItem={({ item, index: i }) => (
            // Pinch to zoom: the system scroll view does it on iPhone.
            <ScrollView
              style={{ width, height: mediaHeight }}
              maximumZoomScale={MAX_ZOOM}
              centerContent
            >
              <FullPhoto
                uri={item}
                said={`${product.name}, photo ${i + 1} of ${photos.length}`}
                width={width}
                height={mediaHeight}
              />
            </ScrollView>
          )}
        />
        <View
          style={[
            styles.top,
            { top: insets.top + 8, left: 16 + insets.left, right: 16 + insets.right },
          ]}
        >
          <RoundIconButton icon="close" label="Close photos" onPress={close} />
          <RoundIconButton icon="share" label="Share this product" onPress={share} />
        </View>
        <View style={styles.lip} />
        <View style={[styles.count, { left: insets.left }]} accessibilityLiveRegion="polite">
          <PeakedPhotoTab label={`${current + 1} of ${photos.length}`} dip={DIP} />
        </View>
      </View>

      <ScrollView contentContainerStyle={{ paddingTop: 8, paddingBottom: insets.bottom + 32 }}>
        <View
          style={[
            styles.about,
            { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right },
          ]}
        >
          <View style={styles.words}>
            <Text style={[textStyles.title, { color: colors.ink }]} accessibilityRole="header">
              {product.name}
            </Text>
            {price ? (
              <Text style={[textStyles.note, { color: colors.muted }]}>
                {[price.price, price.caption].filter(Boolean).join(' ')}
              </Text>
            ) : null}
          </View>
          <Step
            icon="chevronLeft"
            label="Previous photo"
            onPress={() => go(current - 1)}
            isDisabled={current === 0}
          />
          <Step
            icon="chevronRight"
            label="Next photo"
            onPress={() => go(current + 1)}
            isDisabled={current >= photos.length - 1}
          />
        </View>
        {photos.length > 1 ? (
          <PhotoThumbs
            photos={photos.map((uri) => ({ uri, label: '' }))}
            current={current}
            onPick={go}
            size={THUMB}
          />
        ) : null}
      </ScrollView>
    </View>
  );
}

/** The whole photo, so nothing of the product is cut off; a tap fills the frame with it. */
function FullPhoto({
  uri,
  said,
  width,
  height,
}: {
  uri: string;
  said: string;
  width: number;
  height: number;
}) {
  const [isFilled, setFilled] = useState(false);
  const [hasFailed, setFailed] = useState(false);
  return (
    <Pressable
      onPress={() => setFilled((filled) => !filled)}
      accessibilityRole="imagebutton"
      accessibilityLabel={hasFailed ? `${said}, did not load` : said}
      accessibilityHint={isFilled ? 'Shows the whole photo' : 'Fills the frame'}
      style={[styles.photo, { width, height }]}
    >
      {hasFailed ? (
        <>
          <Icon name="camera" size={48} color={colors.ink} />
          <Text style={[textStyles.note, { color: colors.ink }]}>This photo did not load</Text>
        </>
      ) : (
        // Multiply drops a catalogue photo's white ground onto the plate.
        <View style={[styles.blend, { width, height: isFilled ? height : height - LIP }]}>
          <Image
            source={{ uri }}
            onError={() => setFailed(true)}
            style={styles.image}
            resizeMode={isFilled ? 'cover' : 'contain'}
            accessibilityIgnoresInvertColors
          />
        </View>
      )}
    </Pressable>
  );
}

interface StepProps {
  icon: IconName;
  label: string;
  onPress: () => void;
  isDisabled: boolean;
}

/** Previous or Next: a large amber square, grey at an end. */
function Step({ icon, label, onPress, isDisabled }: StepProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled }}
      style={({ pressed }) => [
        styles.step,
        { backgroundColor: isDisabled ? colors.raised : colors.materials },
        pressed && styles.pressed,
      ]}
    >
      <Icon name={icon} size={28} color={isDisabled ? colors.muted : colors.ink} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.page },
  emptyBar: { alignItems: 'flex-start' },
  loading: { padding: pageEdge },
  top: {
    position: 'absolute',
    flexDirection: 'row',
    justifyContent: 'space-between',
    pointerEvents: 'box-none',
  },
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
  count: {
    position: 'absolute',
    right: 0,
    bottom: LIP - DIP - 1,
    height: 0,
    pointerEvents: 'none',
  },
  photo: { alignItems: 'center', justifyContent: 'flex-start', gap: 6 },
  blend: { mixBlendMode: 'multiply' },
  image: { width: '100%', height: '100%' },
  about: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  words: { flex: 1 },
  step: {
    width: 60,
    height: 60,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { transform: [{ scale: 0.97 }] },
});
