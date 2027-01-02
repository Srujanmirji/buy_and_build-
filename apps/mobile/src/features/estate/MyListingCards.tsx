import type { ReactNode } from 'react';
import { router, useSegments } from 'expo-router';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import type { Listing } from '@buybuild/contracts/types';
import { ownListPath } from '@/features/navigation/sections';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { TextLink } from '@/features/ui/TextLink';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { listingCaption, reviewNote } from './myListings';
import { AddPhotos, AskedLink, pageOf, statusBadge, type wordsFor } from './myListingParts';
import { OwnPhoto } from './OwnPhoto';
import { cardActionLabel, type CardAction, type CardControls, type OwnListingCard } from './ownListingCard';
import { Block, Section, TipCard } from './post/parts';
import { FactRow } from './SellParts';
import type { useCardActions } from './useCardActions';

/** The three shapes of a card on My listings: large, compact and taken down. */

/** The actions that keep or win back a place in search: solid. */
const URGENT: ReadonlySet<CardAction> = new Set(['keep_live', 'renew', 'post_again']);

export interface CardProps {
  listing: Listing;
  words: ReturnType<typeof wordsFor>;
  card: OwnListingCard;
  controls: CardControls;
  actions: ReturnType<typeof useCardActions>;
}

type CardTapProps = CardProps & { style?: ViewStyle };

/** The card's own tap, under everything on it, so its button stays a separate target. */
function CardTap({ listing, words, card, controls, actions, style }: CardTapProps) {
  const c = useColors();
  const isPage = controls.tap === 'page';
  return (
    <Pressable
      onPress={isPage ? (pageOf(listing) ?? undefined) : actions.openSheet}
      accessibilityRole="button"
      accessibilityLabel={[words.title, words.line, words.status, card.verified, words.asked, card.note]
        .filter(Boolean)
        .join(', ')}
      accessibilityHint={isPage ? 'Opens the page buyers see' : 'Shows what you can do with it'}
      style={({ pressed }) => [
        StyleSheet.absoluteFill,
        style,
        pressed && { backgroundColor: c.surface },
      ]}
    />
  );
}

/** Words on a card: a tap passes through to the card, whose label already says them. */
function Quiet({ style, children }: { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return (
    <View
      style={[styles.quiet, style]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {children}
    </View>
  );
}

function CardButton({ listing, words, controls, actions }: CardProps) {
  const { button } = controls;
  const isWorking = actions.isBusy && !actions.isManaging;
  if (button === 'manage') {
    return (
      <Button
        label="Manage"
        size="pill"
        variant="soft"
        accessibilityLabel={`Manage ${words.name}`}
        isLoading={isWorking}
        onPress={actions.openSheet}
      />
    );
  }
  const label = cardActionLabel(button, listing.purpose);
  return (
    <Button
      label={label}
      size="pill"
      variant={URGENT.has(button) ? 'primary' : 'soft'}
      accessibilityLabel={`${label}, ${words.name}`}
      isLoading={isWorking}
      onPress={() => actions.perform(button)}
    />
  );
}

/** The count as its own target, above the card's tap. */
function Asked({ listing, words }: Pick<CardProps, 'listing' | 'words'>) {
  if (!words.hasAsked || !words.asked) return null;
  return (
    <View style={styles.asked}>
      <AskedLink listing={listing} asked={words.asked} name={words.name} />
    </View>
  );
}

/** Under a card: our team's note, the next thing worth adding, and what went wrong. */
function Extras({ listing, actions }: CardProps) {
  const c = useColors();
  const note = reviewNote(listing);
  const nudge = listingCaption(listing);
  const isSaidInSheet = actions.isManaging || actions.isDeleting;
  const error = isSaidInSheet ? undefined : (actions.error ?? actions.postAgainError);
  if (!note && !nudge && !error) return null;
  return (
    <View style={[styles.extras, { borderColor: c.line }]}>
      {note ? <ReviewNote {...note} /> : null}
      {nudge ? (
        <View style={styles.nudge}>
          <Icon name="info" size={18} color={c.ink} />
          <Text style={[textStyles.caption, styles.words, { color: c.ink }]}>{nudge}</Text>
        </View>
      ) : null}
      {error ? (
        <Text style={[textStyles.caption, { color: c.danger }]} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

function ReviewNote({ title, text, isRefused = false }: { title: string; text: string; isRefused?: boolean }) {
  return (
    <TipCard icon={isRefused ? 'warning' : 'info'} title={title} tone={isRefused ? 'danger' : 'tint'}>
      {text}
    </TipCard>
  );
}

/** The price, the name and how many asked. The count is a link once somebody has. */
function Words({ listing, words, card, children }: Pick<CardProps, 'listing' | 'words' | 'card'> & { children?: ReactNode }) {
  const c = useColors();
  return (
    <View style={[styles.words, styles.through]}>
      <Quiet>
        {children}
        <Text style={[textStyles.price, { color: c.ink }]}>{words.title}</Text>
        <Text style={[textStyles.bodySmall, { color: c.ink }]}>{words.line}</Text>
        {card.verified ? <Text style={[textStyles.caption, { color: listing.isVerified ? c.good : c.muted }]}>{card.verified}</Text> : null}
        {words.asked && !words.hasAsked ? <Text style={[textStyles.caption, { color: c.muted }]}>{words.asked}</Text> : null}
      </Quiet>
      <Asked listing={listing} words={words} />
    </View>
  );
}

export function LargeCard(props: CardProps) {
  const c = useColors();
  const { listing, words, card } = props;
  return (
    <View style={[styles.large, { backgroundColor: c.page }]}>
      <CardTap {...props} style={styles.tapShape} />
      <View style={[styles.photo, styles.quiet]}>
        <OwnPhoto url={words.photo} emptyLabel="No photo yet" />
        <View style={styles.largeStatus}>{statusBadge(listing.status, words.status)}</View>
      </View>
      <View style={styles.largeFoot}>
        <Words listing={listing} words={words} card={card} />
        <CardButton {...props} />
      </View>
      <View style={styles.largeExtras}>
        <Extras {...props} />
      </View>
    </View>
  );
}

/** Every other state: the photo at the side, and what it needs with its button under them. */
export function CompactCard(props: CardProps) {
  const c = useColors();
  const { listing, words, card } = props;
  return (
    <View style={[styles.compact, { backgroundColor: c.page }]}>
      <CardTap {...props} style={styles.tapShape} />
      <View style={styles.top}>
        {card.canAddPhotos ? (
          <AddPhotos listing={listing} name={words.name} style={styles.thumb} />
        ) : (
          <View style={[styles.thumb, styles.quiet]}>
            <OwnPhoto url={words.photo} isThumb />
          </View>
        )}
        <Words listing={listing} words={words} card={card}>
          <View style={styles.status}>{statusBadge(listing.status, words.status)}</View>
        </Words>
      </View>
      <View style={styles.foot}>
        <Quiet style={styles.footWords}>{card.note ? <Text style={[textStyles.captionStrong, { color: c.ink }]}>{card.note}</Text> : null}</Quiet>
        <CardButton {...props} />
      </View>
      <Extras {...props} />
    </View>
  );
}

export function TakenDownCard({ listing, words, controls, actions }: CardProps) {
  const c = useColors();
  const segments = useSegments();
  const note = reviewNote(listing);
  const error = actions.isDeleting ? undefined : (actions.postAgainError ?? actions.error);
  const isRefused = listing.status === 'rejected';

  return (
    <View style={styles.takenDown}>
      <View style={[styles.compact, styles.takenCard, { backgroundColor: c.page }]}>
        <View style={styles.top}>
          <View style={styles.thumb}>
            <OwnPhoto url={words.photo} isThumb />
          </View>
          <View style={styles.words}>
            <View accessible>
              <View style={styles.status}>{statusBadge(listing.status, words.status)}</View>
              <Text style={[textStyles.price, { color: c.ink }]}>{words.title}</Text>
              <Text style={[textStyles.bodySmall, { color: c.ink }]}>{words.line}</Text>
              {words.asked && !words.hasAsked ? <Text style={[textStyles.caption, { color: c.muted }]}>{words.asked}</Text> : null}
            </View>
            {/* Outside the group above, which a screen reader reads as one thing. */}
            <Asked listing={listing} words={words} />
          </View>
        </View>
        {note ? <ReviewNote {...note} isRefused={isRefused} /> : null}
        {controls.button === 'post_again' ? (
          <Button
            label="Post again"
            accessibilityLabel={`Post ${words.name} again with these details`}
            isLoading={actions.isBusy}
            onPress={() => actions.perform('post_again')}
          />
        ) : null}
        {error ? (
          <Text style={[textStyles.caption, { color: c.danger }]} accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
        <View style={styles.links}>
          <TextLink label="Delete" variant="danger" accessibilityLabel={`Delete ${words.name}`} onPress={actions.askDelete} />
          <TextLink label="Ask our team" onPress={() => router.push(ownListPath(segments, '/support'))} />
        </View>
      </View>
      {controls.button === 'post_again' ? (
        <Section title="When you post again">
          <Block>
            <FactRow icon="check" title="Your answers are filled in" note="It starts a new listing with these answers" />
            <FactRow icon="camera" title="Add the photos again" note="Old photos stay with the old listing" />
            {/* The API's rule after a take-down. */}
            {isRefused ? <FactRow icon="clock" title="We check it first" note="For 30 days, our team looks at each new listing before it goes live" /> : null}
          </Block>
        </Section>
      ) : null}
    </View>
  );
}

const round = { borderRadius: radius.card, borderCurve: 'continuous' } as const;

const styles = StyleSheet.create({
  large: { ...round, padding: 8 },
  photo: { height: 190, overflow: 'hidden', borderRadius: radius.control, borderCurve: 'continuous' },
  largeStatus: { position: 'absolute', top: 10, left: 10 },
  // `box-none`: a tap between the things on a card reaches the card under them.
  largeFoot: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, paddingTop: 10, paddingHorizontal: 6, paddingBottom: 4, pointerEvents: 'box-none' },
  largeExtras: { paddingHorizontal: 6, pointerEvents: 'box-none' },
  compact: { ...round, padding: 14 },
  tapShape: { borderRadius: radius.card },
  quiet: { pointerEvents: 'none' },
  through: { pointerEvents: 'box-none' },
  asked: { alignSelf: 'flex-start' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, pointerEvents: 'box-none' },
  thumb: { width: 104, height: 112, borderRadius: radius.control, borderCurve: 'continuous', overflow: 'hidden' },
  words: { flex: 1, minWidth: 120 },
  status: { marginBottom: 6 },
  foot: { marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, pointerEvents: 'box-none' },
  footWords: { flexGrow: 1, flexShrink: 1, flexBasis: 120 },
  extras: { marginTop: 12, paddingTop: 12, gap: 8, borderTopWidth: 1, pointerEvents: 'box-none' },
  nudge: { flexDirection: 'row', gap: 8, pointerEvents: 'none' },
  takenDown: { gap: 12 },
  takenCard: { gap: 14 },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 16, marginVertical: -8 },
});
