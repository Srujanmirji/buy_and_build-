import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { canEnquire, type EnquireTarget } from '@/features/marketplace/enquiry';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { Photo } from '@/features/ui/Photo';
import { PlainBag } from '@/features/ui/PlainBag';
import { ASSET_BASE_URL } from '@/lib/config';
import { imageUri, smallCopy } from '@/lib/images';
import { pageEdge, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { ShelfCard } from './grouping';
import { CutSteel } from './CutSteel';
import { shelfNote, shelfPrice } from './shelfLayout';

export interface ShelfCardProps {
  card: ShelfCard;
  pincode: string | null;
  onEnquire: (target: EnquireTarget) => void;
  /** Searched words: the lead stands its picture beside them, and the tiles are taller. */
  isSearch: boolean;
}

const openCard = (card: ShelfCard) => router.push(`/material/${card.group.product.skuCode}`);

function NoPhoto() {
  const c = useColors();
  return (
    <View style={styles.noPhoto}>
      <Icon name="camera" size={28} color={c.ink} />
      <Text style={[textStyles.note, { color: c.ink }]}>No photo</Text>
    </View>
  );
}

/** How wide a cement bag stands in each place, and how far it sinks past the picture's foot. */
const BAGS = {
  tile: { width: 100 * scale, sunk: 14 * scale },
  tallTile: { width: 122 * scale, sunk: 18 * scale },
  /** Under a large card's words. No board draws cement here: small enough for the shortest such picture. */
  foot: { width: 120 * scale, sunk: 14 * scale },
  /** Beside the words of a searched lead. */
  side: { width: 164 * scale, sunk: 14 * scale },
};

/** The searched lead's picture column, as a share of its card, and the room the bag leaves in it. */
const SIDE_SHARE = 0.47;
const SIDE_GAP = 10;

/**
 * The product's own photo, cropped to fill its parent, with its white ground
 * dropped onto the pale. Cement is always an unbranded bag, as on its own page.
 */
export function CardPhoto({ card, bag }: { card: ShelfCard; bag: keyof typeof BAGS }) {
  const c = useColors();
  const { width: screenWidth } = useWindowDimensions();
  // The Enquire button floats over the right of a large card's foot.
  const isFoot = bag === 'foot';
  if (card.group.product.category === 'cement') {
    const { width, sunk } = BAGS[bag];
    const column = (screenWidth - 2 * pageEdge) * SIDE_SHARE;
    return (
      <View style={[styles.bagStand, isFoot && styles.bagLeft, { backgroundColor: c.materialsPale }]}>
        <View style={{ marginBottom: -sunk }}>
          <PlainBag width={bag === 'side' ? Math.min(width, column - SIDE_GAP) : width} />
        </View>
      </View>
    );
  }
  const uri = imageUri(card.group.product.imageUrl, ASSET_BASE_URL);
  // The lead cards are drawn too large for the small copy.
  const source = bag === 'tile' || bag === 'tallTile' ? smallCopy(uri) : uri;
  // Under that button "No photo" would be hidden, so there it stands at the top.
  const emptyTop = isFoot ? 8 : undefined;
  return <Photo source={source} isOnPlate plateColor={c.materialsPale} emptyLabel="No photo" emptyTop={emptyTop} iconSize={28} />;
}

/** "Enquire", unless no seller near the buyer has it. */
function Enquire({ card, pincode, onEnquire }: Omit<ShelfCardProps, 'isSearch'>) {
  const { product, sellerCount } = card.group;
  if (MATERIALS_ORDERING || !canEnquire(pincode, sellerCount)) return null;
  // The sheet names the exact size it is about, also on a card that stands for several.
  const press = () => onEnquire({ product: { skuCode: product.skuCode, name: product.name, unit: product.unit } });
  return <Button label="Enquire" variant="secondary" onPress={press} accessibilityLabel={`Enquire about ${card.name}`} />;
}

interface WordsProps {
  card: ShelfCard;
  pincode: string | null;
  note: string | undefined;
  size: 'tile' | 'lead';
  /** Keeps room for a two-line name, so two tiles' prices stay level. */
  isNameHeld?: boolean;
}

function Words({ card, pincode, note, size, isNameHeld = false }: WordsProps) {
  const c = useColors();
  const { price, caption } = shelfPrice(card, pincode);
  const isLead = size === 'lead';
  return (
    <>
      <Text style={[isLead ? textStyles.heading : textStyles.labelSmall, isNameHeld && styles.name, { color: c.ink }]}>{card.name}</Text>
      {price ? <Text style={[isLead ? textStyles.title : textStyles.price, { color: c.ink }]}>{price}</Text> : null}
      {caption ? <Text style={[isLead ? textStyles.note : textStyles.caption, { color: isLead ? c.ink : c.muted }]}>{caption}</Text> : null}
      {note ? (
        <Text style={[isLead ? textStyles.note : [textStyles.caption, styles.note], { color: isLead ? c.ink : c.muted }]}>{note}</Text>
      ) : null}
    </>
  );
}

const label = (card: ShelfCard, pincode: string | null, note: string | undefined) => {
  const { price, caption } = shelfPrice(card, pincode);
  return [card.name, price, caption, note].filter(Boolean).join(', ');
};

/** The large card at the head of the results, on the section's pale tint. */
export function ShelfLead({ card, pincode, onEnquire, isSearch }: ShelfCardProps) {
  const c = useColors();
  const note = shelfNote(card, pincode, true);
  const picture =
    !isSearch && card.group.product.category === 'steel' ? (
      <View style={styles.footSteel}>
        <CutSteel width={348 * scale} />
      </View>
    ) : (
      <View style={isSearch ? styles.sidePicture : styles.footPicture}>
        <CardPhoto card={card} bag={isSearch ? 'side' : 'foot'} />
      </View>
    );
  const target = (
    <Pressable
      onPress={() => openCard(card)}
      accessibilityRole="button"
      accessibilityLabel={label(card, pincode, note)}
      style={({ pressed }) => [!isSearch && styles.tall, pressed && styles.pressed]}
    >
      <View style={!isSearch && styles.leadWords}>
        <Words card={card} pincode={pincode} note={note} size="lead" />
      </View>
      {isSearch ? null : picture}
    </Pressable>
  );
  const enquire = <Enquire card={card} pincode={pincode} onEnquire={onEnquire} />;

  if (isSearch) {
    return (
      <View style={[styles.side, { backgroundColor: c.materialsPale }]}>
        <Pressable onPress={() => openCard(card)} accessible={false} focusable={false} style={styles.sideColumn}>
          {picture}
        </Pressable>
        <View style={styles.sideWords}>
          {target}
          <View style={styles.sideAction}>{enquire}</View>
        </View>
      </View>
    );
  }
  return (
    <View style={[styles.card, { backgroundColor: c.materialsPale }]}>
      {target}
      <View style={styles.floating}>{enquire}</View>
    </View>
  );
}

/** Half a row: the picture, the words, and Enquire at the foot. */
export function ShelfTile({ card, pincode, onEnquire, isSearch }: ShelfCardProps) {
  const c = useColors();
  const note = shelfNote(card, pincode, false);
  return (
    <View style={[styles.card, styles.tile, { backgroundColor: c.page, borderColor: c.line }]}>
      <Pressable
        onPress={() => openCard(card)}
        accessibilityRole="button"
        accessibilityLabel={label(card, pincode, note)}
        style={({ pressed }) => [styles.grow, pressed && styles.pressed]}
      >
        <View style={{ height: (isSearch ? 158 : 128) * scale }}>
          <CardPhoto card={card} bag={isSearch ? 'tallTile' : 'tile'} />
        </View>
        <View style={styles.tileWords}>
          <Words card={card} pincode={pincode} note={note} size="tile" isNameHeld={!isSearch} />
        </View>
      </Pressable>
      <View style={styles.tileAction}>
        <Enquire card={card} pincode={pincode} onEnquire={onEnquire} />
      </View>
    </View>
  );
}

/** A product with neither picture nor price: one slim row. */
export function ShelfRow({ card, pincode, isSearch, onMore }: Omit<ShelfCardProps, 'onEnquire'> & { onMore: () => void }) {
  const c = useColors();
  const note = shelfNote(card, pincode, false);
  const price = shelfPrice(card, pincode).price ?? (isSearch && pincode !== null ? 'No price yet' : undefined);
  return (
    <View style={[styles.card, styles.row, isSearch && styles.rowInset, { backgroundColor: c.page, borderColor: c.line }]}>
      <View style={[styles.thumb, isSearch && styles.thumbInset, { backgroundColor: c.materialsPale }]}>
        <NoPhoto />
      </View>
      <View style={[styles.rowColumn, !isSearch && styles.rowPadded]}>
        <Pressable
          onPress={() => openCard(card)}
          accessibilityRole="button"
          accessibilityLabel={[card.name, price, note].filter(Boolean).join(', ')}
          style={({ pressed }) => [styles.rowTarget, pressed && styles.pressed]}
        >
          <Text style={[textStyles.labelSmall, { color: c.ink }]}>{card.name}</Text>
          {price ? <Text style={[textStyles.price, { color: c.ink }]}>{price}</Text> : null}
          {note ? <Text style={[textStyles.caption, { color: c.muted }]}>{note}</Text> : null}
        </Pressable>
        {isSearch ? <Button label="More materials" variant="quiet" onPress={onMore} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' },
  noPhoto: { flexGrow: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', gap: 6 },
  bagStand: { flexGrow: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden' },
  bagLeft: { alignItems: 'flex-start', paddingLeft: 18 },
  name: { minHeight: 42 },
  note: { marginTop: 6 },
  tall: { minHeight: 322 * scale },
  leadWords: { padding: 18, paddingBottom: 0 },
  footPicture: { flexGrow: 1, minHeight: 170 * scale, marginTop: 8 },
  footSteel: { marginTop: 'auto', marginBottom: 6 },
  floating: { position: 'absolute', right: 16, bottom: 16, minWidth: 116 },
  side: { minHeight: 236 * scale, flexDirection: 'row', gap: 14, borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' },
  sideColumn: { width: `${SIDE_SHARE * 100}%` },
  sidePicture: { flex: 1 },
  sideWords: { flex: 1, paddingTop: 20, paddingRight: 16, paddingBottom: 16 },
  sideAction: { marginTop: 'auto', paddingTop: 12 },
  tile: { flex: 1, borderWidth: 1 },
  grow: { flexGrow: 1 },
  tileWords: { paddingHorizontal: 12, paddingTop: 12 },
  tileAction: { padding: 12 },
  row: { flexDirection: 'row', borderWidth: 1 },
  rowInset: { padding: 14, gap: 14, alignItems: 'center' },
  thumb: { width: 116, minHeight: 112, alignSelf: 'stretch' },
  thumbInset: { width: 104, minHeight: 116, alignSelf: 'center', borderRadius: radius.control, borderCurve: 'continuous' },
  rowColumn: { flex: 1, justifyContent: 'center', gap: 8 },
  rowPadded: { padding: 14 },
  rowTarget: { minHeight: 48, justifyContent: 'center' },
  pressed: { opacity: 0.75 },
});
