import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { Listing } from '@buybuild/contracts/types';
import { ConfirmSheet } from '@/features/ui/ConfirmSheet';
import { Icon, type IconName } from '@/features/ui/Icon';
import { Photo, type PhotoSource } from '@/features/ui/Photo';
import { PhotoLabel } from '@/features/ui/PhotoLabel';
import { Sheet } from '@/features/ui/Sheet';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { cardActionLabel, type CardAction } from './ownListingCard';

export type SheetChoice = CardAction | 'view';

export interface ListingActionsSheetProps {
  listing: Listing;
  isVisible: boolean;
  price: string;
  /** "2 people asked", or what stands in for it on a draft. */
  asked: string | null;
  photo: PhotoSource;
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
  continue: 'pencil',
  edit: 'pencil',
  post_again: 'refresh',
  renew: 'refresh',
  keep_live: 'clock',
  pause: 'pause',
  resume: 'refresh',
  mark_unavailable: 'check',
  put_back: 'refresh',
  delete: 'trash',
};

/** What each choice does, in one line under its name. */
function detail(choice: SheetChoice, status: Listing['status']): string {
  const words: Record<SheetChoice, string> = {
    view: 'The page buyers see.',
    continue: 'Finish and post it.',
    edit:
      status === 'published'
        ? 'It usually stays live while you edit.'
        : 'Change the details or the photos.',
    post_again: 'Starts a new listing with these answers.',
    renew: 'Brings it back to search.',
    keep_live: 'Keeps it in search for longer.',
    pause: 'Hidden from buyers until you resume it.',
    resume: 'Buyers can see it again.',
    mark_unavailable: 'So nobody calls about it.',
    put_back: 'Buyers can see it again.',
    delete:
      status === 'draft'
        ? 'The draft and its photos are deleted.'
        : 'Its photos and everything buyers saved go with it.',
  };
  return words[choice];
}

const labelOf = (choice: SheetChoice, listing: Listing): string =>
  choice === 'view' ? 'View listing' : cardActionLabel(choice, listing.purpose);

/** Everything that can be done with one listing: Edit across, the others two up, Delete last. */
export function ListingActionsSheet(props: ListingActionsSheetProps) {
  const c = useColors();
  const { listing, choices } = props;
  const across: SheetChoice[] = choices.filter((choice) => choice === 'edit' || choice === 'continue');
  const last: SheetChoice[] = choices.filter((choice) => choice === 'delete');
  const grid = choices.filter((choice) => !across.includes(choice) && !last.includes(choice));
  const tile = (choice: SheetChoice, shape: Shape) => (
    <Choice
      key={choice}
      shape={shape}
      icon={ICONS[choice]}
      label={labelOf(choice, listing)}
      detail={detail(choice, listing.status)}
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
          <Photo source={props.photo} />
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
        {across.map((choice) => tile(choice, 'across'))}
        {grid.length > 0 ? (
          <View style={styles.grid}>{grid.map((choice) => tile(choice, 'half'))}</View>
        ) : null}
        {last.map((choice) => tile(choice, 'last'))}
      </View>
    </Sheet>
  );
}

type Shape = 'across' | 'half' | 'last';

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
const ICON_SIZE = 28;

function Choice({ shape, icon, label, detail: line, isDisabled, isBusy, onPress }: ChoiceProps) {
  const c = useColors();
  const { fontScale } = useWindowDimensions();
  const isAcross = shape === 'across';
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
        {
          borderColor: isAcross ? c.properties : c.line,
          backgroundColor: isAcross ? c.propertiesPale : c.page,
        },
        pressed && styles.pressed,
        isDisabled && !isBusy && styles.waiting,
      ]}
    >
      <View style={styles.icon}>
        {isBusy ? <ActivityIndicator color={ink} /> : <Icon name={icon} size={ICON_SIZE} color={ink} />}
      </View>
      <View style={styles.words}>
        <Text style={[textStyles.heading, { color: ink }]}>{label}</Text>
        <Text style={[textStyles.note, styles.detail, { color: isAcross ? c.ink : c.muted }]}>
          {line}
        </Text>
      </View>
    </Pressable>
  );
}

export interface DeleteListingSheetProps {
  listing: Listing;
  isVisible: boolean;
  photo: PhotoSource;
  isDeleting: boolean;
  error?: string;
  onDelete: () => void;
  onClose: () => void;
}

export function DeleteListingSheet(props: DeleteListingSheetProps) {
  const isDraft = props.listing.status === 'draft';
  return (
    <ConfirmSheet
      isVisible={props.isVisible}
      title={isDraft ? 'Delete this draft?' : 'Delete this listing?'}
      message={
        isDraft
          ? 'The draft and its photos are deleted. This can’t be undone.'
          : 'Its photos and everything buyers saved go with it. This can’t be undone.'
      }
      confirmLabel="Delete"
      isDestructive
      isLoading={props.isDeleting}
      error={props.error}
      onConfirm={props.onDelete}
      onClose={props.onClose}
    >
      <View style={styles.deletePhoto}>
        <Photo source={props.photo} />
        <View style={styles.deleteName}>
          <PhotoLabel label={props.listing.title.trim() || 'Untitled draft'} />
        </View>
      </View>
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
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  choice: {
    padding: 16,
    gap: 14,
    borderWidth: 1.5,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  row: { flexDirection: 'row', alignItems: 'center' },
  half: { flexGrow: 1, maxWidth: '100%' },
  icon: { width: ICON_SIZE, height: ICON_SIZE, alignItems: 'center', justifyContent: 'center' },
  waiting: { opacity: 0.5 },
  detail: { marginTop: 2 },
  deletePhoto: {
    height: 176,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  deleteName: { padding: 10 },
  pressed: { opacity: 0.75 },
});
