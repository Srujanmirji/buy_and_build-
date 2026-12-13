import { useId } from 'react';
import type { ListingPhotoTag } from '@buybuild/contracts/types';
import type { PropertyKind } from '@buybuild/utils/listing-form/property-kind';
import { PHOTO_TAG_LABELS, photoTagsFor } from '../lib/photo-tags';

interface PhotoTagSelectProps {
  kind: PropertyKind | null;
  value: ListingPhotoTag | null;
  onChange: (tag: ListingPhotoTag | null) => void;
  /** Which photo, for a screen reader: "photo 3". */
  photoName: string;
  className?: string;
  disabled?: boolean;
}

/**
 * "What's in this photo", optional. A tag the kind no longer offers (the
 * owner changed the kind) stays selected and labelled rather than vanishing.
 */
export function PhotoTagSelect({ kind, value, onChange, photoName, className, disabled }: PhotoTagSelectProps) {
  const id = useId();
  const offered = photoTagsFor(kind);
  const options = value !== null && !offered.includes(value) ? [value, ...offered] : offered;

  return (
    <div className={className}>
      <label htmlFor={id}>
        What’s in this photo<span className="sr-only">, {photoName}</span>
      </label>
      <select
        id={id}
        value={value ?? ''}
        disabled={disabled}
        onChange={(event) => onChange((event.target.value || null) as ListingPhotoTag | null)}
      >
        <option value="">Not sure</option>
        {options.map((tag) => (
          <option key={tag} value={tag}>
            {PHOTO_TAG_LABELS[tag]}
          </option>
        ))}
      </select>
    </div>
  );
}
