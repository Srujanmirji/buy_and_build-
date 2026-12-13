import { useState } from 'react';
import { View } from 'react-native';
import type { OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { bedroomRows } from '@buybuild/utils/listing-form/post-terms';
import { digits } from '@buybuild/utils/listing-form/post-inputs';
import { Button } from '@/features/ui/Button';
import { Field, Subhead, fieldStyles, type FieldsProps } from '../../fields';

type Size = OwnerListingDraft['bedroomSizes'][number];

/** One length and breadth per bedroom, in feet; optional, so asked only when the poster wants to give them. */
export function BedroomSizes({ draft, update }: Pick<FieldsProps, 'draft' | 'update'>) {
  const rows = bedroomRows(draft.bedrooms);
  const hasSizes = draft.bedroomSizes.some((size) => size.length !== '' || size.breadth !== '');
  const [isOpen, setIsOpen] = useState(hasSizes);
  if (rows === 0) return null;
  if (!isOpen) return <Button label="Add bedroom sizes (optional)" variant="secondary" onPress={() => setIsOpen(true)} />;

  const sizes = Array.from({ length: rows }, (_, index) => draft.bedroomSizes[index] ?? { length: '', breadth: '' });
  const change = (index: number, patch: Partial<Size>) =>
    update({ bedroomSizes: sizes.map((size, at) => (at === index ? { ...size, ...patch } : size)) });

  return (
    <>
      <Subhead>Bedroom sizes</Subhead>
      {sizes.map((size, index) => (
        <View key={index} style={fieldStyles.row}>
          <View style={fieldStyles.half}>
            <Field
              label={`Bedroom ${index + 1} length`}
              keyboardType="number-pad"
              value={size.length}
              onChangeText={(text) => change(index, { length: digits(text, 3) })}
              suffix="ft"
              isOptional
            />
          </View>
          <View style={fieldStyles.half}>
            <Field
              label={`Bedroom ${index + 1} breadth`}
              keyboardType="number-pad"
              value={size.breadth}
              onChangeText={(text) => change(index, { breadth: digits(text, 3) })}
              suffix="ft"
              isOptional
            />
          </View>
        </View>
      ))}
    </>
  );
}
