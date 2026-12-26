import type { RefObject } from 'react';
import { router } from 'expo-router';
import { ScrollView, Share, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { Badge } from '@/features/ui/Badge';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { PhotoTop } from '@/features/ui/PhotoTop';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { StickyAction } from '@/features/ui/StickyAction';
import { ASSET_BASE_URL } from '@/lib/config';
import type { PrivateImage } from '@/lib/images';
import { displayMaxScale, pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { IconRow } from '../IconRow';
import { shareMessage } from '../listingPage';
import { draftCard } from './draftCard';
import { Block } from './parts';
import { VideoFailed, type VideoFailedProps } from './VideoFailed';

/** The photo's drawn height over width, and the room the words under it need on a short phone. */
const DRAWN_RATIO = 420 / 412;
const WORDS_HEIGHT = 320;

interface EditDoneProps extends VideoFailedProps {
  headingRef: RefObject<Text | null>;
  /** What the save did: the website's words, from the server's own answer. */
  notice: string;
  /** "Live", "Waiting for approval". */
  badge: string | null;
  draft: OwnerListingDraft;
  /** Only a live listing has a page to open or share. */
  listingCode?: string;
  /** The listing's first photo. */
  cover: PrivateImage | null;
  /** A video picked while editing did not go up. */
  isVideoFailed: boolean;
}

const share = (listing: Parameters<typeof shareMessage>[0]) =>
  void Share.share({ message: shareMessage(listing, ASSET_BASE_URL) }).catch(() => undefined);

/** After the last step of an edit: the listing's photo, what was saved, and the way back to My listings. */
export function EditDone({
  headingRef,
  notice,
  badge,
  draft,
  listingCode,
  cover,
  isVideoFailed,
  ...video
}: EditDoneProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const { isScrolled, scrolling } = useScrolled();
  const { price, unit, name } = draftCard(draft);
  const toListings = () => router.dismissTo('/sell/listings');

  return (
    <View style={[styles.screen, { backgroundColor: c.surface }]}>
      <ScrollView
        {...scrolling}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.page}
      >
        <PhotoTop
          photo={cover?.source ?? null}
          photoHeaders={cover?.headers}
          ratio={Math.min(DRAWN_RATIO, (window.height - WORDS_HEIGHT) / window.width)}
          top={
            <>
              <RoundIconButton icon="close" label="Close" onPress={toListings} />
              <View style={styles.purpose}>
                <Badge label={draft.purpose === 'sale' ? 'For sale' : 'For rent'} />
              </View>
            </>
          }
        />
        <View
          style={[
            styles.cards,
            { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right },
          ]}
        >
          <Block>
            <View style={styles.head}>
              <View style={[styles.circle, { backgroundColor: c.action }]}>
                <Icon name="check" size={24} color={c.onAction} />
              </View>
              <Text
                ref={headingRef}
                style={[textStyles.headline, styles.title, { color: c.ink }]}
                accessibilityRole="header"
                maxFontSizeMultiplier={displayMaxScale}
              >
                Changes saved
              </Text>
            </View>
            <Text style={[textStyles.bodySmall, { color: c.ink }]} accessibilityLiveRegion="polite">
              {notice}
            </Text>
            <View style={[styles.what, { borderColor: c.line }]}>
              <View style={styles.name}>
                <View style={styles.price} accessible>
                  <Text style={[textStyles.price, { color: c.ink }]}>{price}</Text>
                  {unit ? (
                    <Text style={[textStyles.bodySmall, { color: c.ink }]}>{unit}</Text>
                  ) : null}
                </View>
                <Text style={[textStyles.bodySmall, { color: c.ink }]}>{name}</Text>
              </View>
              {badge ? <Badge tone={badge === 'Live' ? 'good' : 'neutral'} label={badge} /> : null}
            </View>
          </Block>
          {isVideoFailed ? <VideoFailed {...video} /> : null}
          <View style={[styles.rows, { backgroundColor: c.page }]}>
            {listingCode && badge === 'Live' ? (
              <IconRow
                icon="eye"
                title="See it as buyers do"
                note="Check the words and photos once"
                onPress={() => router.dismissTo(`/properties/${listingCode}`)}
              />
            ) : null}
            <IconRow
              icon="people"
              title="See leads"
              note="Everyone who has asked about your listings"
              onPress={() => router.dismissTo('/sell/leads')}
            />
            {listingCode && badge === 'Live' ? (
              <IconRow
                icon="share"
                title="Share it again"
                note="Send it to family and friends"
                onPress={() => share({ title: draft.title, listingCode })}
              />
            ) : null}
          </View>
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} />
      <StickyAction>
        <Button label="My listings" onPress={toListings} />
      </StickyAction>
    </View>
  );
}

const styles = StyleSheet.create({
  purpose: { marginLeft: 'auto' },
  screen: { flex: 1 },
  page: { paddingBottom: 24 },
  cards: { paddingTop: 12, gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  circle: {
    width: 48,
    height: 48,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { flex: 1 },
  what: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
    paddingTop: 14,
    borderTopWidth: 1,
  },
  name: { flex: 1, minWidth: 180, gap: 2 },
  price: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 6 },
  rows: {
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
});
