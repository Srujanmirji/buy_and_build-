import { Image, StyleSheet, Text, View } from 'react-native';
import { ROLE_OPTIONS, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { Button } from '@/features/ui/Button';
import { Sheet } from '@/features/ui/Sheet';
import { smallCopy } from '@/lib/images';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { draftCard } from './draftCard';
import { Block } from './parts';
import type { QueuedPhoto } from './photoQueue';
import { labelOf } from './rowValues';
import { sourceOf } from './steps/photos/photoSource';

/** As many of the draft's photos as the sheet shows. */
const SHOWN = 3;

interface StartNewDraftSheetProps {
  isVisible: boolean;
  /** The answers now, and as the saved draft has them. */
  draft: OwnerListingDraft;
  before: OwnerListingDraft | null;
  /** The saved draft's photos, to show what would be lost. */
  photos: readonly QueuedPhoto[];
  floorPlans: number;
  token: string | null;
  onKeep: () => void;
  onStart: () => void;
}

const wantOf = (draft: OwnerListingDraft) => (draft.purpose === 'rent' ? 'Rent it out' : 'Sell it');

/** What was changed that a saved draft cannot take. */
function changed(before: OwnerListingDraft | null, draft: OwnerListingDraft): string {
  if (before && before.purpose !== draft.purpose) return `You changed ${wantOf(before)} to ${wantOf(draft)}.`;
  if (before && before.role !== draft.role) return `You changed ${labelOf(ROLE_OPTIONS, before.role)} to ${labelOf(ROLE_OPTIONS, draft.role)}.`;
  return 'You changed rent or sale, or who is posting.';
}

const counted = (count: number, one: string) => (count === 0 ? '' : `${count} ${one}${count === 1 ? '' : 's'}`);

/** "14 photos, 2 floor plans and your answers for the 4 BHK villa, Keshwapur". */
function lost(before: OwnerListingDraft, photos: number, floorPlans: number): string {
  const files = [counted(photos, 'photo'), counted(floorPlans, 'floor plan')].filter(Boolean).join(', ');
  const name = draftCard(before).name;
  return `${files ? `${files} and your` : 'Your'} answers${name ? ` for the ${name}` : ''}`;
}

/** Rent or sale and who is posting are fixed on a draft: changing them replaces it, photos and all. */
export function StartNewDraftSheet({ isVisible, draft, before, photos, floorPlans, token, onKeep, onStart }: StartNewDraftSheetProps) {
  const c = useColors();
  const uploaded = photos.filter((photo) => photo.status === 'uploaded');
  return (
    <Sheet
      isVisible={isVisible}
      title="Start a new draft?"
      onClose={onKeep}
      footer={
        <View style={styles.buttons}>
          <Button label="Keep my draft" variant="dark" onPress={onKeep} />
          <Button label="Start new draft" variant="destructive" onPress={onStart} />
          <Text style={[textStyles.caption, styles.last, { color: c.muted }]}>A deleted draft cannot be brought back.</Text>
        </View>
      }
    >
      <Text style={[textStyles.body, { color: c.ink }]}>{changed(before, draft)} That needs a fresh draft, so the saved one will be deleted.</Text>
      <Block title="You will lose">
        {uploaded.length > 0 ? (
          <View style={styles.photos} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {uploaded.slice(0, SHOWN).map((photo) => {
              const { source, headers } = sourceOf(photo, token);
              return source ? (
                <Image key={photo.id} source={{ uri: smallCopy(source), headers }} style={[styles.photo, { backgroundColor: c.raised }]} />
              ) : null;
            })}
          </View>
        ) : null}
        <Text style={[textStyles.body, { color: c.ink }]}>{lost(before ?? draft, uploaded.length, floorPlans)}</Text>
      </Block>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  buttons: { gap: 10 },
  last: { textAlign: 'center' },
  photos: { flexDirection: 'row', gap: 8 },
  photo: { flex: 1, height: 84, borderRadius: radius.control },
});
