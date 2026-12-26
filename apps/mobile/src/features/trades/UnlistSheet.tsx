import { StyleSheet, Text, View } from 'react-native';
import type { OwnProvider } from '@buybuild/contracts/types';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { Photo } from '@/features/ui/Photo';
import { Sheet } from '@/features/ui/Sheet';
import { radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { tradeLabel } from './providerDisplay';
import { tradeCrop, tradeIcon, tradePicture } from './tradePhotos';

const WHAT_HAPPENS = [
  { icon: 'searchOff', words: 'People won’t find it any more.' },
  {
    icon: 'document',
    words: 'Its quotes are withdrawn and unfinished bookings cancelled, and each customer is told.',
  },
] as const;

interface UnlistSheetProps {
  business: OwnProvider;
  isVisible: boolean;
  onClose: () => void;
  onUnlist: () => void;
  /** Left out when it is not live, so there is nothing to pause. */
  onPause?: () => void;
  isBusy: boolean;
  /** The server's reason when the last try was refused; the sheet stays for another. */
  error: string;
}

/** Unlisting cannot be undone, so it says what goes and asks. */
export function UnlistSheet({
  business,
  isVisible,
  onClose,
  onUnlist,
  onPause,
  isBusy,
  error,
}: UnlistSheetProps) {
  const c = useColors();
  return (
    <Sheet
      isVisible={isVisible}
      title={`Unlist ${business.businessName}?`}
      onClose={onClose}
      footer={
        <View style={styles.footer}>
          {error ? (
            <Text style={[textStyles.note, { color: c.danger }]} accessibilityRole="alert">
              {error}
            </Text>
          ) : null}
          <Button
            label="Unlist"
            variant="destructive"
            accessibilityLabel={`Unlist ${business.businessName}`}
            onPress={onUnlist}
            isLoading={isBusy}
          />
          {onPause ? (
            <Button
              label="Pause instead"
              variant="soft"
              accessibilityLabel={`Pause ${business.businessName} instead`}
              onPress={onPause}
              disabled={isBusy}
            />
          ) : null}
          <Button label="Cancel" variant="quiet" onPress={onClose} disabled={isBusy} />
        </View>
      }
    >
      <View style={[styles.business, { backgroundColor: c.tint }]}>
        <View style={styles.photo}>
          <Photo
            source={tradePicture(business.category)}
            crop={tradeCrop(tradePicture(business.category), 'own')}
            fallbackIcon={tradeIcon(business.category)}
            iconSize={32}
            emptyColor={c.page}
          />
        </View>
        <View style={styles.words}>
          <Text style={[textStyles.rowTitle, { color: c.ink }]}>{business.businessName}</Text>
          <Text style={[textStyles.note, { color: c.ink }]}>{tradeLabel(business.category)}</Text>
        </View>
      </View>
      {/* One block, so the sheet's gap does not fall on one side of the divider only. */}
      <View>
        {WHAT_HAPPENS.map(({ icon, words }, index) => (
          <View
            key={icon}
            style={[styles.row, index > 0 && [styles.divided, { borderTopColor: c.line }]]}
          >
            <View style={[styles.tile, { backgroundColor: c.tint }]}>
              <Icon name={icon} size={22} color={c.ink} />
            </View>
            <Text style={[textStyles.body, styles.words, { color: c.ink }]}>{words}</Text>
          </View>
        ))}
      </View>
      <Text style={[textStyles.heading, { color: c.danger }]}>This can’t be undone.</Text>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  business: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 10,
    borderRadius: radius.tile,
    borderCurve: 'continuous',
  },
  photo: { width: 84 * scale, height: 76 * scale, borderRadius: radius.pill, overflow: 'hidden' },
  words: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 },
  divided: { borderTopWidth: 1 },
  tile: {
    width: 44,
    height: 44,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: { gap: 12 },
});
