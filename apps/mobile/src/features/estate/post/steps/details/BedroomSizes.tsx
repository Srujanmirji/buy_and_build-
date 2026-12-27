import { useState } from 'react';
import { View } from 'react-native';
import type { OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { bedroomRows } from '@buybuild/utils/listing-form/post-terms';
import { digits } from '@buybuild/utils/listing-form/post-inputs';
import { Field, fieldStyles, type FieldsProps } from '../../fields';
import { RowAction, SubLegend } from '../../parts';

type Size = OwnerListingDraft['bedroomSizes'][number];

/** One length and breadth per bedroom, in feet; optional, so asked only when the poster wants to give them. */
export function BedroomSizes({ draft, update }: Pick<FieldsProps, 'draft' | 'update'>) {
  const rows = bedroomRows(draft.bedrooms);
  const hasSizes = draft.bedroomSizes.some((size) => size.length !== '' || size.breadth !== '');
  const [isOpen, setIsOpen] = useState(hasSizes);
  if (rows === 0) return null;
  if (!isOpen) return <RowAction title="Bedroom sizes" detail="Optional, in feet" action="Add" onPress={() => setIsOpen(true)} />;

  const sizes = Array.from({ length: rows }, (_, index) => draft.bedroomSizes[index] ?? { length: '', breadth: '' });
  const change = (index: number, patch: Partial<Size>) =>
    update({ bedroomSizes: sizes.map((size, at) => (at === index ? { ...size, ...patch } : size)) });
  const side = (index: number, size: Size, key: keyof Size) => (
    <View style={fieldStyles.half}>
      <Field
        label={`Bedroom ${index + 1} ${key}`}
        keyboardType="number-pad"
        value={size[key]}
        onChangeText={(text) => change(index, { [key]: digits(text, 3) })}
        suffix="ft"
      />
    </View>
  );

  return (
    <>
      <SubLegend note="Optional">Bedroom sizes</SubLegend>
      {sizes.map((size, index) => (
        <View key={index} style={fieldStyles.row}>
          {side(index, size, 'length')}
          {side(index, size, 'breadth')}
        </View>
      ))}
    </>
  );
}
