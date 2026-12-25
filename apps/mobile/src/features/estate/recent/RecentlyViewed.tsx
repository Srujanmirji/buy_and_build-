import { router, Stack, useSegments } from 'expo-router';
import type { PublicListing } from '@buybuild/contracts/types';
import { AccessibilityInfo, FlatList, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useComparedListings } from '@/features/estate/compare/useCompare';
import { RefreshError } from '@/features/estate/RefreshError';
import { ResultRow } from '@/features/estate/ResultCard';
import { SaveHeart } from '@/features/estate/SaveHeart';
import { isCramped } from '@/features/estate/savedCards';
import { leadPlace, resultWords } from '@/features/estate/searchResults';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { homeMethod } from '@/features/notifications/inbox';
import { useHiddenCodes } from '@/features/reveals/useHiddenCodes';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { PhotoCard } from '@/features/ui/PhotoCard';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { TextLink } from '@/features/ui/TextLink';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { pageEdge } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { useRecentCodes } from './recentHomes';
import { isStillWaiting, recentRows } from './recentStore';

/** How far the newest card reaches up into the tinted header, as drawn. */
const LIFT = 112;
const LEAD_HEIGHT = 344;

/**
 * The listings this phone opened lately, newest first. Only their codes are
 * kept, so each is read afresh: a new price shows, and one that was sold,
 * rented or taken down drops out, as on the website.
 */
export function RecentlyViewed() {
  const c = useColors();
  const segments = useSegments();
  const tabSpace = useTabBarSpace();
  const { width, fontScale } = useWindowDimensions();
  const { isScrolled, scrolling } = useScrolled();
  const { listings: hidden } = useHiddenCodes();
  const { codes, clear } = useRecentCodes();
  const kept = (codes ?? []).filter((code) => !hidden.has(code));
  // The server has no way to ask for several at once, and there are eight at most.
  const { listings, isLoading, failed, retry } = useComparedListings(kept);
  const live = listings.filter((listing) => listing.isAvailable);
  const isWaiting = isStillWaiting(codes, isLoading, live.length);
  const rows = isWaiting ? [] : recentRows(live, isCramped(width, fontScale));
  // One clock per render, so every card agrees.
  const now = new Date();

  const clearAll = () => {
    clear();
    AccessibilityInfo.announceForAccessibility('Recently viewed cleared');
  };

  const nothing = isWaiting ? (
    <View style={styles.sides}>
      <LoadingSkeleton label="Loading what you viewed" variant="full" count={1} />
    </View>
  ) : failed.length > 0 ? (
    <ScreenState
      kind="error"
      title="Couldn't load these"
      message="Check your connection, then try again."
      action={{ label: 'Try again', onPress: retry }}
    />
  ) : (
    <ScreenState
      kind="empty"
      title={kept.length > 0 ? 'No longer listed' : 'Nothing viewed yet'}
      message={
        kept.length > 0
          ? 'The listings you viewed have since been rented, sold or taken down.'
          : 'Listings you open appear here, so you can get back to them.'
      }
      // A sibling tab ignores `dismissTo`; see `homeMethod`.
      action={{
        label: 'Browse properties',
        onPress: () => router[homeMethod(segments)]('/properties'),
      }}
    />
  );

  return (
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      <Stack.Screen options={{ title: 'Recently viewed', headerShown: false }} />
      <FlatList
        {...scrolling}
        data={rows}
        keyExtractor={(row) => row.items.map((listing) => listing.listingCode).join()}
        renderItem={({ item }) => (
          <View style={styles.sides}>
            {item.kind === 'large' && item.items[0] ? (
              <LeadCard listing={item.items[0]} now={now} />
            ) : (
              <ResultRow deal="buy" kind={item.kind} items={item.items} isFirst={false} now={now} />
            )}
          </View>
        )}
        ItemSeparatorComponent={Gap}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + tabSpace }]}
        ListHeaderComponent={
          <View style={rows.length > 0 ? styles.lifted : styles.header}>
            <ScreenHeader
              tone="properties"
              leading="back"
              title="Recently viewed"
              subtitle="Kept on this phone only."
              overlap={rows.length > 0 ? LIFT : 0}
              right={
                kept.length > 0 ? (
                  <TextLink
                    label="Clear"
                    accessibilityLabel="Clear recently viewed"
                    onPress={clearAll}
                    isAtEnd
                  />
                ) : undefined
              }
            />
          </View>
        }
        ListEmptyComponent={nothing}
        ListFooterComponent={
          rows.length > 0 && failed.length > 0 ? (
            <View style={[styles.sides, styles.footer]}>
              <RefreshError message="Some could not be loaded." onRetry={retry} />
            </View>
          ) : null
        }
      />
      <StatusBarCover isShown={isScrolled} tone="properties" />
    </View>
  );
}

/** The newest, drawn as Saved draws its top card: a big price, then place and size on one line. */
function LeadCard({ listing, now }: { listing: PublicListing; now: Date }) {
  const { price, priceUnit, title } = resultWords(listing, 'small', now);
  const photo = imageUri(listing.coverImageUrl, API_BASE_URL);
  const place = leadPlace(listing);
  const spoken = [priceUnit ? `${price} ${priceUnit}` : price, title, place];
  return (
    <PhotoCard
      size="large"
      isLead
      height={LEAD_HEIGHT}
      cornerInset={10}
      photo={photo}
      price={price}
      priceUnit={priceUnit}
      title={title}
      place={place}
      accessibilityLabel={[...spoken, photo ? null : 'No photo yet'].filter(Boolean).join(', ')}
      onPress={() => router.push(`/properties/${listing.listingCode}`)}
      corner={<SaveHeart listing={listing} />}
    />
  );
}

function Gap() {
  return <View style={styles.gap} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { flexGrow: 1 },
  header: { marginBottom: 16 },
  // The newest card reaches up into the header.
  lifted: { marginBottom: -LIFT },
  sides: { paddingHorizontal: pageEdge },
  gap: { height: 12 },
  footer: { marginTop: 12 },
});
