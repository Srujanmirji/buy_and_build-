import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import type { Listing } from '@buybuild/contracts/types';
import { Button } from '@/features/ui/Button';
import { PhotoLabel } from '@/features/ui/PhotoLabel';
import { TextLink } from '@/features/ui/TextLink';
import { radius, scale, shadows, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { listingCaption, reviewNote } from './myListings';
import { AddPhotos, AskedLink, pageOf, statusBadge, type wordsFor } from './myListingParts';
import { OwnPhoto } from './OwnPhoto';
import { cardActionLabel, type CardAction, type CardControls, type OwnListingCard } from './ownListingCard';
import { postAgainNote } from './post/editFlow';
import type { useCardActions } from './useCardActions';

/** The four shapes of a card on My listings: large, compact, draft and taken down. */

/** The actions that keep or win back a place in search: orange. */
const URGENT: ReadonlySet<CardAction> = new Set(['keep_live', 'renew', 'post_again']);

export interface CardProps {
  listing: Listing;
  words: ReturnType<typeof wordsFor>;
  card: OwnListingCard;
  controls: CardControls;
  actions: ReturnType<typeof useCardActions>;
}

type CardTapProps = CardProps & { children?: ReactNode; style?: ViewStyle };

/** The card's own tap, under everything on it, so its button stays a separate target. */
function CardTap({ listing, words, card, controls, actions, children, style }: CardTapProps) {
  const c = useColors();
  const isPage = controls.tap === 'page';
  return (
    <Pressable
      onPress={isPage ? (pageOf(listing) ?? undefined) : actions.openSheet}
      accessibilityRole="button"
      accessibilityLabel={[words.title, words.line, words.status, words.asked, card.note]
        .filter(Boolean)
        .join(', ')}
      accessibilityHint={isPage ? 'Opens the page buyers see' : 'Shows what you can do with it'}
      style={({ pressed }) => [
        StyleSheet.absoluteFill,
        style,
        // Over a photo the photo dims; a plain card takes the off-white.
        pressed && (children ? styles.pressed : { backgroundColor: c.surface }),
      ]}
    >
      {children}
    </Pressable>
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
        variant="secondary"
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
      variant={URGENT.has(button) ? 'primary' : 'secondary'}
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
    <View style={styles.extras}>
      {note ? <ReviewNote {...note} /> : null}
      {nudge ? <Text style={[textStyles.note, styles.nudge, { color: c.muted }]}>{nudge}</Text> : null}
      {error ? (
        <Text style={[textStyles.note, styles.nudge, { color: c.danger }]} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

function ReviewNote({ title, text }: { title: string; text: string }) {
  const c = useColors();
  return (
    <View style={[styles.note, { backgroundColor: c.propertiesPale }]}>
      <Text style={[textStyles.noteStrong, { color: c.ink }]}>{title}</Text>
      <Text style={[textStyles.body, { color: c.ink }]} selectable>
        {text}
      </Text>
    </View>
  );
}

export function LargeCard(props: CardProps) {
  const c = useColors();
  const { listing, words } = props;
  return (
    <View>
      <View style={[styles.large, { backgroundColor: c.line }]}>
        <CardTap {...props}>
          <OwnPhoto url={words.photo} emptyLabel="No photo yet" />
        </CardTap>
        <Quiet style={styles.largeStatus}>
          <View style={[styles.statusPlate, { backgroundColor: c.overPhoto }]}>
            {statusBadge(listing.status, words.status)}
          </View>
        </Quiet>
        <View style={[styles.plate, { backgroundColor: c.overPhoto }]}>
          <View style={[styles.plateWords, styles.through]}>
            <Quiet>
              <Text style={[textStyles.title, { color: c.ink }]}>{words.title}</Text>
              <Text style={[textStyles.bodySmall, { color: c.ink }]}>{words.line}</Text>
              {words.asked && !words.hasAsked ? (
                <Text style={[textStyles.note, { color: c.muted }]}>{words.asked}</Text>
              ) : null}
            </Quiet>
            <Asked listing={listing} words={words} />
          </View>
          <CardButton {...props} />
        </View>
      </View>
      <Extras {...props} />
    </View>
  );
}

export function CompactCard(props: CardProps) {
  const c = useColors();
  const { listing, words, card } = props;
  return (
    <View style={[styles.compact, { borderColor: c.line, backgroundColor: c.page }]}>
      <CardTap {...props} style={styles.tapShape} />
      <View style={styles.top}>
        {card.canAddPhotos ? (
          <AddPhotos listing={listing} name={words.name} style={styles.thumb} />
        ) : (
          <View style={[styles.thumb, styles.quiet]}>
            <OwnPhoto url={words.photo} isThumb />
          </View>
        )}
        <View style={[styles.words, styles.through]}>
          <Quiet>
            {statusBadge(listing.status, words.status)}
            <Text style={[textStyles.heading, styles.price, { color: c.ink }]}>{words.title}</Text>
            <Text style={[textStyles.bodySmall, { color: c.ink }]}>{words.line}</Text>
            {words.asked && !words.hasAsked ? (
              <Text style={[textStyles.note, { color: c.muted }]}>{words.asked}</Text>
            ) : null}
          </Quiet>
          <Asked listing={listing} words={words} />
        </View>
      </View>
      <View style={styles.foot}>
        <Quiet style={styles.footWords}>
          {card.note ? (
            <Text style={[textStyles.labelSmall, { color: c.ink }]}>{card.note}</Text>
          ) : null}
        </Quiet>
        <View>
          <CardButton {...props} />
        </View>
      </View>
      <Extras {...props} />
    </View>
  );
}

export function DraftCard(props: CardProps) {
  const c = useColors();
  const { words, card } = props;
  return (
    <View>
      <View style={[styles.draft, { borderColor: c.muted, backgroundColor: c.propertiesPale }]}>
        <CardTap {...props} style={styles.tapShape} />
        <Quiet style={styles.draftWords}>
          <PhotoLabel label={words.status} />
          <Text style={[textStyles.heading, styles.price, { color: c.ink }]}>{words.title}</Text>
          <Text style={[textStyles.note, { color: c.ink }]}>{words.line}</Text>
          <Text style={[textStyles.bodySmall, { color: c.ink }]}>{card.note}</Text>
        </Quiet>
        <View>
          <CardButton {...props} />
        </View>
      </View>
      <Extras {...props} />
    </View>
  );
}

export function TakenDownCard({ listing, words, controls, actions }: CardProps) {
  const c = useColors();
  const note = reviewNote(listing);
  const again = postAgainNote(listing.status);
  // Drawn as two paragraphs: what carries over, then the wait after a take-down.
  const wait = again.indexOf(' For ');
  const paragraphs = wait < 0 ? [again] : [again.slice(0, wait), again.slice(wait + 1)];
  const error = actions.isDeleting ? undefined : (actions.postAgainError ?? actions.error);

  return (
    <View style={[styles.takenDown, { backgroundColor: c.page }]}>
      <View style={[styles.top, styles.takenTop]} accessible>
        <View style={styles.thumb}>
          <OwnPhoto url={words.photo} isThumb />
        </View>
        <View style={[styles.words, styles.centred]}>
          {statusBadge(listing.status, words.status)}
          <Text style={[textStyles.title, styles.price, { color: c.ink }]}>{words.title}</Text>
          <Text style={[textStyles.bodySmall, { color: c.ink }]}>{words.line}</Text>
          {words.asked && !words.hasAsked ? (
            <Text style={[textStyles.note, { color: c.muted }]}>{words.asked}</Text>
          ) : null}
        </View>
      </View>
      <View style={styles.takenBody}>
        {/* Outside the group above, which a screen reader reads as one thing. */}
        <Asked listing={listing} words={words} />
        {note ? <ReviewNote {...note} /> : null}
        {controls.button === 'post_again' ? (
          <View style={styles.again}>
            <Button
              label="Post again with these details"
              accessibilityLabel={`Post ${words.name} again with these details`}
              isLoading={actions.isBusy}
              onPress={() => actions.perform('post_again')}
            />
          </View>
        ) : null}
        {paragraphs.map((paragraph) => (
          <Text key={paragraph} style={[textStyles.bodySmall, styles.paragraph, { color: c.ink }]}>
            {paragraph}
          </Text>
        ))}
        {error ? (
          <Text
            style={[textStyles.note, styles.paragraph, { color: c.danger }]}
            accessibilityRole="alert"
          >
            {error}
          </Text>
        ) : null}
        <View style={styles.delete}>
          <TextLink
            label="Delete"
            variant="danger"
            accessibilityLabel={`Delete ${words.name}`}
            onPress={actions.askDelete}
          />
        </View>
      </View>
    </View>
  );
}

const round = { borderRadius: radius.card, borderCurve: 'continuous' } as const;

const styles = StyleSheet.create({
  large: {
    ...round,
    minHeight: 336 * scale,
    justifyContent: 'flex-end',
    overflow: 'hidden',
    padding: 10,
    paddingTop: 64,
  },
  largeStatus: { position: 'absolute', top: 10, left: 10 },
  statusPlate: { borderRadius: radius.badge, borderCurve: 'continuous' },
  // `box-none`: a tap between the things on a card reaches the card under them.
  plate: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 12,
    padding: 14,
    paddingLeft: 16,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    pointerEvents: 'box-none',
  },
  plateWords: { flexGrow: 1, flexShrink: 1 },
  compact: { ...round, padding: 12, borderWidth: 1 },
  tapShape: { borderRadius: radius.card },
  quiet: { pointerEvents: 'none' },
  through: { pointerEvents: 'box-none' },
  asked: { alignSelf: 'flex-start' },
  top: { flexDirection: 'row', gap: 14, pointerEvents: 'box-none' },
  thumb: {
    width: 116 * scale,
    height: 124,
    borderRadius: radius.segment,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  words: { flex: 1 },
  centred: { alignSelf: 'center' },
  price: { marginTop: 6 },
  foot: {
    marginTop: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 12,
    pointerEvents: 'box-none',
  },
  footWords: { flexGrow: 1, flexShrink: 1, flexBasis: 120, paddingLeft: 4 },
  draft: {
    ...round,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    borderWidth: 1.5,
    borderStyle: 'dashed',
  },
  draftWords: { flexGrow: 1, flexShrink: 1, flexBasis: 160 },
  extras: { marginTop: 10, gap: 8 },
  note: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    gap: 2,
  },
  nudge: { paddingLeft: 4 },
  takenDown: { ...round, boxShadow: shadows.card },
  takenTop: { padding: 14 },
  takenBody: { paddingHorizontal: 14, paddingBottom: 16 },
  again: { marginTop: 14 },
  paragraph: { marginTop: 8 },
  delete: { alignSelf: 'flex-start', marginTop: 4, marginBottom: -8 },
  pressed: { opacity: 0.75 },
});
