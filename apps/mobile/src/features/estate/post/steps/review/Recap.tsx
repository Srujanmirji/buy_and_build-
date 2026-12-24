import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { Icon, type IconName } from '@/features/ui/Icon';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { DRAFT_STEPS, type DraftStep } from '../../draftFlow';
import { Block, RowCard, RowItem } from '../../parts';
import { reviewLine } from '../../rowValues';

type EarlierStep = Exclude<DraftStep, 'review'>;
const EARLIER = DRAFT_STEPS.filter((step): step is EarlierStep => step !== 'review');
const PARTS: Record<EarlierStep, { name: string; icon: IconName }> = {
  basics: { name: 'What it is', icon: 'home' },
  location: { name: 'Where', icon: 'pin' },
  details: { name: 'Size', icon: 'floors' },
  pricing: { name: 'Price', icon: 'tag' },
  photos: { name: 'Photos and title', icon: 'camera' },
  amenities: { name: 'What comes with it', icon: 'star' },
};

/** Everything said so far, each row the way back to its step. */
export function Recap({ draft, onEdit }: { draft: OwnerListingDraft; onEdit: (step: DraftStep) => void }) {
  const c = useColors();
  return (
    <Block title="Check your listing">
      <RowCard>
        {EARLIER.map((step) => {
          const { name, icon } = PARTS[step];
          const line = reviewLine(step, draft) || 'Nothing added';
          return (
            <RowItem key={step}>
              <Pressable
                onPress={() => onEdit(step)}
                accessibilityRole="button"
                accessibilityLabel={`Edit ${name.toLowerCase()}, ${line}`}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                <View style={[styles.plate, { backgroundColor: c.propertiesPale }]}>
                  <Icon name={icon} size={22} color={c.ink} />
                </View>
                <View style={styles.words}>
                  <Text style={[textStyles.rowTitle, { color: c.ink }]}>{name}</Text>
                  <Text style={[textStyles.note, { color: c.muted }]}>{line}</Text>
                </View>
                <Text style={[textStyles.labelSmall, styles.edit, { color: c.ink }]}>Edit</Text>
              </Pressable>
            </RowItem>
          );
        })}
      </RowCard>
    </Block>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 76, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  plate: { width: 44, height: 44, borderRadius: radius.control, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, gap: 1 },
  edit: { textDecorationLine: 'underline' },
  pressed: { opacity: 0.75 },
});
