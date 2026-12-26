import type { RefObject } from 'react';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { Badge } from '@/features/ui/Badge';
import { Button } from '@/features/ui/Button';
import { PhotoTop } from '@/features/ui/PhotoTop';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { displayMaxScale, pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { draftCard } from './draftCard';
import type { QueuedPhoto } from './photoQueue';
import { sourceOf } from './steps/photos/photoSource';
import { VideoFailed, type VideoFailedProps } from './VideoFailed';

/** The photo's drawn height over width, and the room the words under it need on a short phone. */
const DRAWN_RATIO = 598 / 412;
const WORDS_HEIGHT = 320;

interface EditDoneProps extends VideoFailedProps {
  headingRef: RefObject<Text | null>;
  /** What the save did: the website's words, from the server's own answer. */
  notice: string;
  /** "Live", "Waiting for approval". */
  badge: string | null;
  draft: OwnerListingDraft;
  photos: readonly QueuedPhoto[];
  token: string | null;
  /** A video picked while editing did not go up. */
  isVideoFailed: boolean;
}

/** After the last step of an edit: the listing's photo, what was saved, and the way back to My listings. */
export function EditDone({ headingRef, notice, badge, draft, photos, token, isVideoFailed, ...video }: EditDoneProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const { isScrolled, scrolling } = useScrolled();
  const { price, unit, name } = draftCard(draft);
  const cover = photos.find((photo) => photo.status === 'uploaded');
  const { source, headers } = cover ? sourceOf(cover, token) : { source: null, headers: undefined };
  const toListings = () => router.dismissTo('/sell/listings');

  return (
    <View style={[styles.screen, { backgroundColor: c.surface }]}>
      <ScrollView
        {...scrolling}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: Math.max(32, insets.bottom + 16) }}
      >
        <PhotoTop
          photo={source}
          photoHeaders={headers}
          ratio={Math.min(DRAWN_RATIO, (window.height - WORDS_HEIGHT) / window.width)}
          status={draft.purpose === 'sale' ? 'For sale' : 'For rent'}
          top={<RoundIconButton icon="close" label="Close" onPress={toListings} />}
        />
        <View style={{ paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right }}>
          <Text
            ref={headingRef}
            style={[textStyles.display, { color: c.ink }]}
            accessibilityRole="header"
            maxFontSizeMultiplier={displayMaxScale}
          >
            Changes saved
          </Text>
          <Text style={[textStyles.body, styles.notice, { color: c.ink }]} accessibilityLiveRegion="polite">
            {notice}
          </Text>
          <View style={[styles.what, { borderColor: c.line }]}>
            <View style={styles.name}>
              <View style={styles.price} accessible>
                <Text style={[textStyles.title, { color: c.ink }]}>{price}</Text>
                {unit ? <Text style={[textStyles.body, { color: c.ink }]}>{unit}</Text> : null}
              </View>
              <Text style={[textStyles.body, { color: c.ink }]}>{name}</Text>
            </View>
            {badge ? <Badge tone="solid" label={badge} /> : null}
          </View>
          {isVideoFailed ? (
            <View style={styles.video}>
              <VideoFailed {...video} />
            </View>
          ) : null}
          <Button label="Back to my listings" onPress={toListings} />
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  notice: { marginTop: 6 },
  what: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, marginVertical: 24, paddingVertical: 16, borderTopWidth: 1, borderBottomWidth: 1 },
  name: { flex: 1, minWidth: 180, gap: 2 },
  price: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8 },
  video: { marginBottom: 14 },
});
