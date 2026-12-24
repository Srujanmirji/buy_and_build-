import type { RefObject } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { previewListing } from '@buybuild/utils/listing-form/post-preview';
import type { OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { PhotoHero } from '@/features/ui/PhotoHero';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { StepProgress } from '@/features/ui/StepProgress';
import { useColors } from '@/lib/useColors';
import { textStyles } from '@/lib/theme';
import { shortType } from '../../../listingCard';
import { cardHeadline, priceParts } from '../../../listingDisplay';
import type { QueuedPhoto } from '../../photoQueue';
import { bedroomsShown, listedByLine } from '../../rowValues';
import { sourceOf } from '../photos/photoSource';

interface ReviewHeroProps {
  draft: OwnerListingDraft;
  /** Photos on the draft, cover first. */
  photos: readonly QueuedPhoto[];
  token: string | null;
  step: number;
  total: number;
  /** Where a screen reader lands on this step. */
  headingRef: RefObject<Text | null>;
  onBack: () => void;
  onClose: () => void;
}

/** "4 BHK villa", "Office", or who a PG is for. */
function whatItIs(draft: OwnerListingDraft): string {
  const listing = previewListing(draft, null);
  if (listing.propertyType === 'pg') return cardHeadline(listing);
  const type = shortType(listing.propertyType);
  if (draft.category !== 'residential' || draft.bedrooms === '') return type.charAt(0).toUpperCase() + type.slice(1);
  return `${bedroomsShown(draft.bedrooms)}${draft.bedrooms === '0' ? '' : ' BHK'} ${type}`;
}

/** The top of the last step: the listing's own page as buyers will open it. */
export function ReviewHero({ draft, photos, token, step, total, headingRef, onBack, onClose }: ReviewHeroProps) {
  const c = useColors();
  const listing = previewListing(draft, null);
  const { amount, per } = priceParts(listing);
  const cover = photos.find((photo) => photo.status === 'uploaded');
  const { source, headers } = cover ? sourceOf(cover, token) : { source: null, headers: undefined };

  return (
    <PhotoHero
      photo={source}
      photoHeaders={headers}
      hasTopFade
      ratio={640 / 412}
      textRise={120}
      title={amount}
      titleUnit={per ? 'a month' : undefined}
      line={`${whatItIs(draft)}, ${listing.localityPublic}`}
      detail={`${listing.city} · ${listedByLine(draft.role)}`}
      top={
        <View style={styles.top}>
          <View style={styles.row}>
            <RoundIconButton icon="chevronLeft" label="Back" onPress={onBack} />
            <Text ref={headingRef} style={[textStyles.labelStrong, styles.title, { color: c.ink }]} accessibilityRole="header">
              How buyers will see it
            </Text>
            <RoundIconButton icon="close" label="Close" onPress={onClose} />
          </View>
          <StepProgress step={step} total={total} />
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  top: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  title: { flex: 1, textAlign: 'center' },
});
