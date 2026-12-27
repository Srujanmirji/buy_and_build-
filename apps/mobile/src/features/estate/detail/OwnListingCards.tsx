import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import type { Listing, PublicListing } from '@buybuild/contracts/types';
import { useReceivedRevealCounts } from '@/features/reveals/useReveals';
import { Button } from '@/features/ui/Button';
import { FactRows } from '@/features/ui/FactRows';
import { Icon, type IconName } from '@/features/ui/Icon';
import { TextLink } from '@/features/ui/TextLink';
import { useSession } from '@/lib/sessionContext';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { actionLabel, askedByCode, type ListingAction } from '../myListings';
import { ownListingCard, ownListingHref } from '../ownListingCard';
import { useCardActions } from '../useCardActions';
import { Section } from './parts';

/** What the poster sees on their own page that a buyer does not (board OwnListing). */

/** Over the page, until it is closed. */
export function OwnStrip({ own, topInset, onClose }: { own: Listing; topInset: number; onClose: () => void }) {
  const c = useColors();
  return (
    <View style={[styles.strip, { backgroundColor: c.tint, paddingTop: topInset + 6 }]}>
      <Icon name="eye" size={22} color={c.ink} />
      <View style={styles.words}>
        <Text style={[textStyles.rowTitle, { color: c.ink }]} accessibilityRole="header">
          {/* A sold home keeps its page; a paused one has none until it is resumed. */}
          {own.status === 'published' || own.status === 'unavailable'
            ? 'This is your listing, as buyers see it'
            : 'This is your listing. Buyers cannot see it now'}
        </Text>
        <Text style={[textStyles.note, { color: c.ink }]}>Only you can see this strip.</Text>
      </View>
      <TextLink label="Close" accessibilityLabel="Close this note" onPress={onClose} />
    </View>
  );
}

/** How it is doing, and what it still lacks. */
export function OwnFigures({ own, listing }: { own: Listing; listing: PublicListing }) {
  const { user } = useSession();
  const counts = useReceivedRevealCounts(user?.id ?? null);
  const asked = askedByCode(counts.data)(listing.listingCode);
  const figures = [
    ...(own.viewCount == null ? [] : [{ value: own.viewCount, label: own.viewCount === 1 ? 'Time opened' : 'Times opened' }]),
    ...(asked == null ? [] : [{ value: asked, label: asked === 1 ? 'Person asked' : 'People asked' }]),
  ];
  const hasVideo = Boolean(listing.video || listing.videoUrl);
  const hasPlans = (listing.floorPlans?.length ?? 0) > 0;
  const addMedia = () => router.push(ownListingHref(own.id, own.status, 'photos'));
  return (
    <>
      {figures.length > 0 ? (
        <Section title="Since you posted it">
          <View style={styles.figures}>
            {figures.map(({ value, label }) => (
              <Figure key={label} value={value} label={label} />
            ))}
          </View>
          {asked ? (
            <TextLink
              label="See who contacted you"
              onPress={() => router.dismissTo({ pathname: '/sell/leads', params: { listing: listing.listingCode } }, { withAnchor: true })}
            />
          ) : null}
        </Section>
      ) : null}
      {hasVideo && hasPlans ? null : (
        <Section title="Show buyers more">
          {hasPlans ? null : <AddRow icon="floors" title="Floor plan" note="Shows how the rooms fit together" onPress={addMedia} />}
          {hasVideo ? null : <AddRow icon="video" title="Short video" note="A walk through the place" onPress={addMedia} />}
        </Section>
      )}
    </>
  );
}

function Figure({ value, label }: { value: number; label: string }) {
  const c = useColors();
  return (
    <View style={styles.words} accessible accessibilityLabel={`${value} ${label}`}>
      <Text style={[textStyles.display, { color: c.ink }]}>{value.toLocaleString('en-IN')}</Text>
      <Text style={[textStyles.note, { color: c.muted }]}>{label}</Text>
    </View>
  );
}

function AddRow({ icon, title, note, onPress }: { icon: IconName; title: string; note: string; onPress: () => void }) {
  const c = useColors();
  return (
    <View style={styles.add}>
      <View style={[styles.circle, { backgroundColor: c.tint }]}>
        <Icon name={icon} size={22} color={c.ink} />
      </View>
      <View style={styles.words}>
        <Text style={[textStyles.rowTitle, { color: c.ink }]}>{title}</Text>
        <Text style={[textStyles.note, { color: c.muted }]}>{note}</Text>
      </View>
      <Button label="Add" variant="soft" size="pill" accessibilityLabel={`Add a ${title.toLowerCase()}`} onPress={onPress} />
    </View>
  );
}

/** Who can reach them, then selling, pausing or putting it back: only what the API accepts from this state. */
export function OwnControls({ own, listing }: { own: Listing; listing: PublicListing }) {
  const c = useColors();
  const actions = useCardActions(own);
  const card = ownListingCard(own);
  const offered = [card.primary, ...card.menu].filter(
    (action): action is ListingAction => action !== null && action in WORDS,
  );
  const isRent = own.purpose === 'rent';
  const live = isRent ? 'Is it rented?' : 'Is it sold?';
  return (
    <>
      <Section title="How buyers reach you">
        <View style={styles.reach}>
          <Icon name="lock" size={20} color={c.ink} />
          <Text style={[textStyles.body, styles.words, { color: c.ink }]}>
            Your number stays hidden until a buyer signs in and asks for it. You get their number too.
          </Text>
        </View>
        {listing.shareWithAgents == null || listing.listedBy !== 'owner' ? null : (
          <>
            <FactRows facts={[{ label: 'Agents can contact you', value: listing.shareWithAgents ? 'Yes' : 'No' }]} />
            <TextLink label="Change this" accessibilityLabel="Change whether agents can contact you" onPress={() => router.push(ownListingHref(own.id, own.status))} />
          </>
        )}
      </Section>
      {offered.length > 0 ? (
        <Section title={own.status === 'published' ? live : 'Is it back on the market?'}>
          <Text style={[textStyles.body, { color: c.ink }]}>
            {own.status === 'published'
              ? `Mark it ${isRent ? 'rented' : 'sold'} and the calls stop. You can also pause it for some time.`
              : WORDS[offered[0] ?? 'put_back']}
          </Text>
          {actions.error ? (
            <Text style={[textStyles.bodySmall, styles.error, { color: c.danger }]} accessibilityRole="alert">
              {actions.error}
            </Text>
          ) : null}
          <View style={styles.buttons}>
            {offered.map((action) => (
              <Button
                key={action}
                label={actionLabel(action, own.purpose)}
                variant="secondary"
                size="small"
                isLoading={actions.busyChoice === action}
                disabled={actions.isBusy}
                onPress={() => actions.perform(action)}
              />
            ))}
          </View>
        </Section>
      ) : null}
      {actions.blockedSheet}
    </>
  );
}

/** Deleting stays in My listings, behind its own question. */
const WORDS: Partial<Record<string, string>> = {
  keep_live: 'Keep it in search for longer.',
  pause: 'Hidden from buyers until you resume it.',
  mark_unavailable: 'So nobody calls about it.',
  resume: 'It is paused. Resume it and buyers can see it again.',
  put_back: 'Put it back and buyers can see it again.',
  renew: 'It left search. Renew it to bring it back.',
};

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 6 },
  words: { flex: 1 },
  figures: { flexDirection: 'row', gap: 12 },
  add: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  circle: { width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  reach: { flexDirection: 'row', gap: 12 },
  buttons: { marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  error: { marginTop: 8 },
});
