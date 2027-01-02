import { Stack, router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PublicListing } from '@buybuild/contracts/types';
import { listedAreaSqft } from '@buybuild/utils/formatters';
import { formatArea } from '@/lib/area';
import { contactPoster, pageTitle } from '@/features/estate/detail/detailModel';
import { MediaFoot, useCanContact } from '@/features/estate/detail/MediaFoot';
import { PhotoGrid } from '@/features/estate/detail/PhotoGrid';
import { shareListing } from '@/features/estate/DetailHero';
import { IconRow } from '@/features/estate/IconRow';
import type { LabelledPhoto } from '@/features/estate/listingDisplay';
import { ListingVideos } from '@/features/estate/ListingExtras';
import { mediaPhotos } from '@/features/estate/listingPage';
import { NoteCard } from '@/features/estate/NoteCard';
import { PlanImage } from '@/features/estate/PlanImage';
import { useListing } from '@/features/estate/useListings';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { HeaderButton, ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { API_BASE_URL } from '@/lib/config';
import { pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/**
 * All of a home's photos, or its floor plans (boards Gallery and FloorPlans). A
 * photo or a plan opens the full-screen viewer.
 */
export default function Photos() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { code, plans } = useLocalSearchParams<{ code: string; plans?: string }>();
  const isPlans = plans === '1';
  const noun = isPlans ? 'floor plan' : 'photo';
  const query = useListing(code ?? '');
  const listing = query.data;
  const photos = listing ? mediaPhotos(listing, API_BASE_URL, isPlans) : [];
  const hasFoot = useCanContact(listing);
  const open = (index: number) =>
    router.push({
      pathname: '/photos/[code]',
      params: { code: code ?? '', index: String(index), ...(isPlans ? { plans: '1' } : {}) },
    });

  return (
    <View style={[styles.screen, { backgroundColor: c.surface }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenHeader
        leading="back"
        title={isPlans ? 'Floor plans' : 'Photos'}
        subtitle={listing ? pageTitle(listing) : undefined}
        isPinned
        right={
          listing ? (
            <HeaderButton
              icon="share"
              label="Share this property"
              onPress={() => shareListing(listing)}
            />
          ) : null
        }
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.page,
          {
            paddingLeft: pageEdge + insets.left,
            paddingRight: pageEdge + insets.right,
            paddingBottom: hasFoot ? 24 : Math.max(32, insets.bottom + 16),
          },
        ]}
      >
        {query.isPending ? (
          <LoadingSkeleton label={`Loading ${noun}s`} variant="full" count={2} />
        ) : listing && photos.length > 0 ? (
          isPlans ? (
            <Plans listing={listing} plans={photos} onOpen={open} />
          ) : (
            <PhotoGrid photos={photos} onOpen={open} />
          )
        ) : (
          <ScreenState
            kind={query.isError ? 'error' : 'empty'}
            title={query.isError ? `Couldn't load ${noun}s` : `No ${noun}s yet`}
            message={
              query.isError
                ? 'Check your connection, then try again.'
                : `The owner hasn’t added ${noun}s for this home.`
            }
            action={
              query.isError
                ? { label: 'Try again', onPress: () => void query.refetch() }
                : undefined
            }
          />
        )}
        {listing && !isPlans ? <PhotosNext listing={listing} /> : null}
      </ScrollView>
      {listing ? <MediaFoot listing={listing} /> : null}
    </View>
  );
}

/** After the photos: the way to the plans, and the video, which plays here. */
function PhotosNext({ listing }: { listing: PublicListing }) {
  const count = listing.floorPlans?.length ?? 0;
  return (
    <>
      {count > 0 ? (
        <OverlapCard>
          <IconRow
            icon="floors"
            title={count === 1 ? 'Floor plan' : 'Floor plans'}
            note={count === 1 ? '1 drawing' : `${count} drawings`}
            onPress={() =>
              router.push({
                pathname: '/properties/[code]/photos',
                params: { code: listing.listingCode, plans: '1' },
              })
            }
          />
        </OverlapCard>
      ) : null}
      <ListingVideos listing={listing} />
    </>
  );
}

function Plans({
  listing,
  plans,
  onOpen,
}: {
  listing: PublicListing;
  plans: readonly LabelledPhoto[];
  onOpen: (index: number) => void;
}) {
  const c = useColors();
  const area = listedAreaSqft(listing);
  return (
    <>
      {area ? (
        <View style={styles.size}>
          <Icon name="area" size={20} color={c.ink} />
          <Text
            style={[textStyles.rowTitle, styles.words, { color: c.ink }]}
          >{`${formatArea(area)} in all`}</Text>
        </View>
      ) : null}
      {plans.map(({ uri }, index) => (
        <OverlapCard key={uri}>
          <View style={styles.planTop}>
            <Text style={[textStyles.heading, styles.words, { color: c.ink }]}>
              {plans.length === 1 ? 'Floor plan' : `Plan ${index + 1} of ${plans.length}`}
            </Text>
            <Button
              label="Open"
              variant="soft"
              size="pill"
              accessibilityLabel={`Open floor plan ${index + 1} of ${plans.length} full screen`}
              onPress={() => onOpen(index)}
            />
          </View>
          <PlanImage
            uri={uri}
            style={styles.drawing}
            label={`Floor plan ${index + 1} of ${plans.length}`}
            isLarge
          />
        </OverlapCard>
      ))}
      <View style={styles.note}>
        <NoteCard
          icon="info"
          title={`Plans are from the ${contactPoster(listing)}`}
          message="Measure the rooms yourself before you order furniture."
        />
      </View>
      <OverlapCard>
        <IconRow
          icon="floors"
          title="Want to change the layout?"
          note="Ask an architect"
          onPress={() =>
            router.dismissTo(
              { pathname: '/experts', params: { type: 'architects' } },
              { withAnchor: true },
            )
          }
        />
      </OverlapCard>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { flexGrow: 1, paddingTop: 14 },
  size: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  note: { marginTop: 12 },
  planTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  drawing: { width: '100%', aspectRatio: 346 / 324, marginTop: 10 },
  words: { flex: 1 },
});
