import type { ListingPhotoTag } from '@buybuild/contracts/types';
import { PHOTO_TAG_LABELS } from '@buybuild/utils/listing-form/photo-tags';
import { Button } from '@/features/ui/Button';
import { Sheet } from '@/features/ui/Sheet';
import { ChoiceGroup, FieldError } from '../../fields';
import type { QueuedPhoto } from '../../photoQueue';
import { photoTile } from '../../photoTile';

/** The answer for a photo nobody has named yet. */
const NOT_SURE = 'none';

interface PhotoSheetProps {
  isVisible: boolean;
  /** The last photo opened: kept while the sheet slides away. Null before the first. */
  photo: QueuedPhoto | null;
  name: string;
  isCover: boolean;
  /** What a photo of this kind of property can show. */
  tags: readonly ListingPhotoTag[];
  onClose: () => void;
  onRetry: () => void;
  onCover: () => void;
  onRemove: () => void;
  onTag: (tag: ListingPhotoTag | null) => void;
}

/** What can be done with one photo or floor plan. */
export function PhotoSheet({ isVisible, photo, name, isCover, tags, onClose, onRetry, onCover, onRemove, onTag }: PhotoSheetProps) {
  const current = photo?.tag ?? null;
  const upload = photo ? photoTile(photo) : null;
  // A tag the kind no longer offers stays listed and chosen, as on the website.
  const offered = current !== null && !tags.includes(current) ? [current, ...tags] : tags;
  const options: { value: ListingPhotoTag | typeof NOT_SURE; label: string }[] = [
    { value: NOT_SURE, label: 'Not sure' },
    ...offered.map((tag) => ({ value: tag, label: PHOTO_TAG_LABELS[tag] })),
  ];
  return (
    <Sheet isVisible={isVisible} title={current ? PHOTO_TAG_LABELS[current] : name} onClose={onClose}>
      <FieldError message={upload?.reason ?? ''} />
      {upload?.canRetry ? <Button label="Try again" variant="secondary" onPress={onRetry} accessibilityHint="Uploads it again" /> : null}
      {photo?.kind === 'photo' ? (
        <>
          {isCover ? null : <Button label="Make cover" variant="secondary" onPress={onCover} />}
          <ChoiceGroup legend="What it shows" options={options} value={current ?? NOT_SURE} onChange={(tag) => onTag(tag === NOT_SURE ? null : tag)} />
        </>
      ) : null}
      <Button label="Remove" variant="destructive" onPress={onRemove} />
    </Sheet>
  );
}
