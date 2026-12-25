import { Image, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { Sheet } from '@/features/ui/Sheet';
import { smallCopy } from '@/lib/images';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { QueuedPhoto } from './photoQueue';
import { sourceOf } from './steps/photos/photoSource';

/** As many of the draft's photos as the sheet shows. */
const SHOWN = 3;

interface StartNewDraftSheetProps {
  isVisible: boolean;
  /** The saved draft's photos, to show what would be lost. */
  photos: readonly QueuedPhoto[];
  token: string | null;
  onKeep: () => void;
  onStart: () => void;
}

/** Rent or sale and who is posting are fixed on a draft: changing them replaces it, photos and all. */
export function StartNewDraftSheet({ isVisible, photos, token, onKeep, onStart }: StartNewDraftSheetProps) {
  const c = useColors();
  const uploaded = photos.filter((photo) => photo.status === 'uploaded').slice(0, SHOWN);
  return (
    <Sheet
      isVisible={isVisible}
      title="Start a new draft?"
      onClose={onKeep}
      footer={
        <View style={styles.buttons}>
          <Button label="Keep it as it was" variant="quiet" onPress={onKeep} />
          <Button label="Start a new draft" variant="destructive" onPress={onStart} />
        </View>
      }
    >
      {uploaded.length > 0 ? (
        <View style={styles.photos} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {uploaded.map((photo) => {
            const { source, headers } = sourceOf(photo, token);
            return source ? (
              <Image key={photo.id} source={{ uri: smallCopy(source), headers }} style={[styles.photo, { backgroundColor: c.raised }]} />
            ) : null;
          })}
        </View>
      ) : null}
      <Text style={[textStyles.body, { color: c.ink }]}>
        Changing rent or sale, or who is posting, replaces your saved draft.{' '}
        <Text style={textStyles.rowTitle}>Anything saved on it, photos included, is deleted.</Text>
      </Text>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  buttons: { gap: 10 },
  photos: { flexDirection: 'row', gap: 8 },
  photo: { flex: 1, maxWidth: 120, height: 104, borderRadius: radius.control },
});
