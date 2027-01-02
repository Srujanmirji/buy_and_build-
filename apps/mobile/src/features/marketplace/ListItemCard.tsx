import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { MaterialPhoto } from '@/features/catalogue/MaterialPhoto';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { TextLink } from '@/features/ui/TextLink';
import { minTouch, radius, textStyles } from '@/lib/theme';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import { MAX_QUANTITY } from './enquiry';
import type { ListedProduct } from './materialList';
import { manyOf, priceWords } from './productWords';

const PHOTO = 72;
const BOX = 112;
/** Room for one line of digits and the border: Android cuts their tops off in a lower box. */
const BOX_LINE = 32;
/** The most a typed quantity grows: bigger, and seven digits would outgrow the room between the two buttons. */
const BOX_MAX_SCALE = 2.5;

interface ListItemCardProps {
  product: ListedProduct;
  /** Left out without a pincode: then neither prices nor shops are known. */
  pincode: string | null;
  onOpen: () => void;
  onQuantity: (quantity: number) => void;
  onRemove: () => void;
}

/** One product on "Your list": what it is, how many if the buyer says, and Remove. */
export function ListItemCard({
  product,
  pincode,
  onOpen,
  onQuantity,
  onRemove,
}: ListItemCardProps) {
  const c = useColors();
  const [isFocused, setFocused] = useState(false);
  const { fontScale } = useWindowDimensions();
  const boxScale = Math.min(Math.max(fontScale, 1), BOX_MAX_SCALE);
  const { name, unit, quantity, shopCount, priceRange, category, imageUrl } = product;
  const many = manyOf(unit);
  // Typing more is cut to the limit, so say what it is.
  const limit = quantity >= MAX_QUANTITY ? 'Up to 10,00,000' : '';
  useAnnounce(limit);
  const label = `How many ${many} of ${name}? Optional`;
  const price = pincode && shopCount > 0 ? priceWords(priceRange, unit) : null;
  const shops =
    pincode === null
      ? ''
      : shopCount === 0
        ? `No shop near ${pincode} sells this yet`
        : `${shopCount} ${shopCount === 1 ? 'shop' : 'shops'} near you`;

  return (
    <OverlapCard>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={[name, price?.price, price?.caption, shops].filter(Boolean).join(', ')}
        style={({ pressed }) => [styles.top, pressed && styles.pressed]}
      >
        <View style={[styles.photo, { backgroundColor: c.tint }]}>
          <MaterialPhoto category={category} imageUrl={imageUrl} height={PHOTO} />
        </View>
        <View style={styles.words}>
          <Text style={[textStyles.rowTitle, { color: c.ink }]}>{name}</Text>
          {price ? <Text style={[textStyles.price, { color: c.ink }]}>{price.price}</Text> : null}
          {price?.caption ? (
            <Text style={[textStyles.note, { color: c.muted }]}>{price.caption}</Text>
          ) : null}
          {shops ? <Text style={[textStyles.note, { color: c.muted }]}>{shops}</Text> : null}
        </View>
      </Pressable>

      {/* The box says this itself. */}
      <Text
        style={[textStyles.noteStrong, styles.label, { color: c.ink }]}
        accessibilityElementsHidden
        importantForAccessibility="no"
      >
        {label}
      </Text>
      <View style={styles.quantity}>
        {/* Never wraps inside: the box gives way before a button drops to another line. */}
        <View style={styles.stepper}>
          <RoundIconButton
            icon="minus"
            variant="onPage"
            label={`Fewer ${many} of ${name}`}
            isDisabled={quantity === 0}
            onPress={() => onQuantity(quantity - 1)}
          />
          <TextInput
            value={quantity > 0 ? String(quantity) : ''}
            onChangeText={(text) =>
              onQuantity(Math.min(MAX_QUANTITY, Number(text.replace(/\D/g, ''))))
            }
            keyboardType="number-pad"
            returnKeyType="done"
            maxLength={7}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            cursorColor={c.ink}
            accessibilityLabel={label}
            maxFontSizeMultiplier={BOX_MAX_SCALE}
            style={[
              textStyles.input,
              styles.box,
              { width: BOX * boxScale, minHeight: Math.max(minTouch, BOX_LINE * boxScale), color: c.ink, borderColor: c.controlLine },
              isFocused && [styles.focused, { outlineColor: c.ink }],
            ]}
          />
          <RoundIconButton
            icon="plus"
            variant="onPage"
            label={`More ${many} of ${name}`}
            isDisabled={quantity >= MAX_QUANTITY}
            onPress={() => onQuantity(quantity + 1)}
          />
        </View>
        <Text style={[textStyles.note, { color: c.muted }]}>{many}</Text>
      </View>
      {limit ? (
        <Text
          style={[textStyles.note, styles.limit, { color: c.muted }]}
          accessibilityLiveRegion="polite"
        >
          {limit}
        </Text>
      ) : null}
      {/* Its own width: stretched across the card, a tap on blank space removed the product. */}
      <View style={styles.remove}>
        <TextLink
          label="Remove"
          accessibilityLabel={`Remove ${name} from your list`}
          onPress={onRemove}
        />
      </View>
    </OverlapCard>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', gap: 12 },
  pressed: { opacity: 0.75 },
  photo: {
    width: PHOTO,
    height: PHOTO,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  words: { flex: 1, gap: 1 },
  label: { marginTop: 12, marginBottom: 6 },
  quantity: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1, maxWidth: '100%' },
  box: {
    flexShrink: 1,
    minWidth: 0,
    paddingVertical: 0,
    paddingHorizontal: 8,
    textAlign: 'center',
    borderWidth: 1.5,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  limit: { marginTop: 6 },
  remove: { alignItems: 'flex-start' },
  focused: { outlineWidth: 3, outlineOffset: 3 },
});
