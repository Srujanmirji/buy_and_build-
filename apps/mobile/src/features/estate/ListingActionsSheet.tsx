import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import type { Listing } from '@buybuild/contracts/types';
import { Button } from '@/features/ui/Button';
import { ConfirmSheet } from '@/features/ui/ConfirmSheet';
import { Icon, type IconName } from '@/features/ui/Icon';
import { Sheet } from '@/features/ui/Sheet';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { OwnPhoto } from './OwnPhoto';
import { cardActionLabel, type CardAction } from './ownListingCard';

export type SheetChoice = CardAction | 'view' | 'leads';

export interface ListingActionsSheetProps {
  listing: Listing;
  isVisible: boolean;
  price: string;
  /** "2 people asked", or what stands in for it on a draft. */
  asked: string | null;
  photo: string | null;
  badge: ReactNode;
  choices: readonly SheetChoice[];
  isBusy: boolean;
  /** The one being carried out. */
  busyChoice: CardAction | null;
  error?: string;
  onChoose: (choice: SheetChoice) => void;
  onClose: () => void;
}

const ICONS: Record<SheetChoice, IconName> = {
  view: 'eye',
  leads: 'people',
  continue: 'pencil',
  edit: 'pencil',
  papers: 'shield',
  post_again: 'refresh',
  renew: 'refresh',
  keep_live: 'clock',
  pause: 'block',
  resume: 'refresh',
  mark_unavailable: 'check',
  put_back: 'refresh',
  delete: 'trash',
};

/** What each choice does, in one line under its name. */
function detail(choice: SheetChoice, status: Listing['status'], asked: string | null): string {
  const words: Record<SheetChoice, string> = {
    view: 'The page buyers see',
    leads: asked ?? '',
    continue: 'Finish and post it',
    edit:
      status === 'published'
        ? 'It usually stays live while you change it.'
        : 'Change the details or the photos.',
    papers: 'Proof of ownership for our team to check',
    post_again: 'Starts a new listing with these answers',
    renew: 'Brings it back to search',
    keep_live: 'Keeps it in search for longer',
    pause: 'Hide it until you resume',
    resume: 'Buyers can see it again',
    mark_unavailable: 'So nobody calls about it',
    put_back: 'Buyers can see it again',
    delete: 'Photos go too, and you cannot get it back',
  };
  return words[choice];
}

function labelOf(choice: SheetChoice, listing: Listing): string {
  if (choice === 'view') return 'See it';
  return choice === 'leads' ? 'See leads' : cardActionLabel(choice, listing.purpose);
}

/** Everything that can be done with one listing: Edit as the main button, the others two up, Delete last. */
export function ListingActionsSheet(props: ListingActionsSheetProps) {
  const c = useColors();
  const { listing, choices } = props;
  const main = choices.find((choice) => choice === 'edit' || choice === 'continue');
  const last: SheetChoice[] = choices.filter((choice) => choice === 'delete');
  const grid = choices.filter((choice) => choice !== main && !last.includes(choice));
  const tile = (choice: SheetChoice, shape: Shape) => (
    <Choice
      key={choice}
      shape={shape}
      icon={ICONS[choice]}
      label={labelOf(choice, listing)}
      detail={detail(choice, listing.status, props.asked)}
      isDisabled={props.isBusy}
      isBusy={props.busyChoice === choice}
      onPress={() => props.onChoose(choice)}
    />
  );

  return (
    <Sheet
      isVisible={props.isVisible}
      title={listing.title.trim() || 'Untitled draft'}
      onClose={props.onClose}
    >
      <View style={styles.head}>
        <View style={[styles.thumb, { backgroundColor: c.line }]}>
          <OwnPhoto url={props.photo} isThumb />
        </View>
        <View style={styles.words}>
          <Text style={[textStyles.titleSmall, { color: c.ink }]}>{props.price}</Text>
          {props.asked ? (
            <Text style={[textStyles.bodySmall, { color: c.muted }]}>{props.asked}</Text>
          ) : null}
        </View>
        <View>{props.badge}</View>
      </View>
      {props.error ? (
        <Text style={[textStyles.note, { color: c.danger }]} accessibilityRole="alert">
          {props.error}
        </Text>
      ) : null}
      <View style={styles.tiles}>
        {main ? (
          <View style={styles.main}>
            <Button
              label={labelOf(main, listing)}
              accessibilityHint={detail(main, listing.status, null)}
              isLoading={props.busyChoice === main}
              disabled={props.isBusy}
              onPress={() => props.onChoose(main)}
            />
            <Text style={[textStyles.caption, styles.mainNote, { color: c.muted }]}>
              {detail(main, listing.status, null)}
            </Text>
          </View>
        ) : null}
        {grid.length > 0 ? (
          <View style={styles.grid}>{grid.map((choice) => tile(choice, 'half'))}</View>
        ) : null}
        {last.map((choice) => tile(choice, 'last'))}
      </View>
    </Sheet>
  );
}

type Shape = 'half' | 'last';

interface ChoiceProps {
  shape: Shape;
  icon: IconName;
  label: string;
  detail: string;
  isDisabled: boolean;
  isBusy: boolean;
  onPress: () => void;
}

/** Two half tiles and their gap fit a 320 phone; larger text stacks them. */
const HALF_BASIS = 128;
const ICON_SIZE = 24;

function Choice({ shape, icon, label, detail: line, isDisabled, isBusy, onPress }: ChoiceProps) {
  const c = useColors();
  const { fontScale } = useWindowDimensions();
  const ink = shape === 'last' ? c.danger : c.ink;
  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${line}`}
      accessibilityState={{ disabled: isDisabled, busy: isBusy }}
      style={({ pressed }) => [
        styles.choice,
        shape === 'half' ? [styles.half, { flexBasis: HALF_BASIS * fontScale }] : styles.row,
        { backgroundColor: c.page },
        pressed && styles.pressed,
        isDisabled && !isBusy && styles.waiting,
      ]}
    >
      <View style={styles.icon}>
        {isBusy ? (
          <ActivityIndicator color={ink} />
        ) : (
          <Icon name={icon} size={ICON_SIZE} color={ink} />
        )}
      </View>
      <View style={styles.words}>
        <Text style={[textStyles.rowTitle, { color: ink }]}>{label}</Text>
        <Text style={[textStyles.caption, { color: c.muted }]}>{line}</Text>
      </View>
    </Pressable>
  );
}

export interface DeleteListingSheetProps {
  listing: Listing;
  isVisible: boolean;
  photo: string | null;
  price: string;
  isBusy: boolean;
  busyChoice: CardAction | null;
  error?: string;
  /** Left out where the listing cannot be paused. */
  onPause?: () => void;
  onDelete: () => void;
  onClose: () => void;
}

export function DeleteListingSheet(props: DeleteListingSheetProps) {
  const c = useColors();
  const { onPause } = props;
  const isPausing = props.busyChoice === 'pause';
  const isDraft = props.listing.status === 'draft';
  return (
    <ConfirmSheet
      isVisible={props.isVisible}
      title={isDraft ? 'Delete this draft?' : 'Delete this listing?'}
      message={
        isDraft
          ? 'Its photos go too. You cannot undo this.'
          : `Its photos go too, and it leaves the saved list of every buyer. You cannot undo this.${onPause ? ' If you only want a break, pause it instead.' : ''}`
      }
      confirmLabel="Delete"
      isDestructive
      cancelLabel="Keep it"
      isLoading={props.isBusy && !isPausing}
      other={
        onPause ? (
          <Button
            label="Pause instead"
            variant="soft"
            onPress={onPause}
            isLoading={isPausing}
            disabled={props.isBusy}
          />
        ) : null
      }
      error={props.error}
      onConfirm={props.onDelete}
      onClose={props.onClose}
    >
      <View style={styles.deletePhoto}>
        <OwnPhoto url={props.photo} />
      </View>
      <Text style={[textStyles.rowTitle, { color: c.ink }]}>
        {isDraft
          ? props.price
          : [props.listing.title.trim(), props.price].filter(Boolean).join(', ')}
      </Text>
    </ConfirmSheet>
  );
}

const styles = StyleSheet.create({
  // 16 above and 18 below, as drawn: the sheet already leaves 12 and 16.
  head: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 4, marginBottom: 2 },
  thumb: {
    width: 92,
    height: 76,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  words: { flexShrink: 1, flexGrow: 1 },
  tiles: { gap: 10 },
  main: { gap: 8, marginBottom: 4 },
  mainNote: { textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  choice: {
    padding: 14,
    gap: 14,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  row: { flexDirection: 'row', alignItems: 'center' },
  half: { flexGrow: 1, maxWidth: '100%' },
  icon: { width: ICON_SIZE, height: ICON_SIZE, alignItems: 'center', justifyContent: 'center' },
  waiting: { opacity: 0.5 },
  deletePhoto: {
    height: 176,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  pressed: { opacity: 0.75 },
});
