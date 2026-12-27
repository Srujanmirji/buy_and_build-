import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { Icon, type IconName } from '@/features/ui/Icon';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { DRAFT_STEPS, type DraftStep } from '../../draftFlow';
import { Section } from '../../parts';
import { reviewLine } from '../../rowValues';

type EarlierStep = Exclude<DraftStep, 'review'>;
const EARLIER = DRAFT_STEPS.filter((step): step is EarlierStep => step !== 'review');
const PARTS: Record<EarlierStep, { name: string; icon: IconName }> = {
  basics: { name: 'What it is', icon: 'home' },
  location: { name: 'Where', icon: 'pin' },
  details: { name: 'Size', icon: 'ruler' },
  pricing: { name: 'Price', icon: 'rupee' },
  photos: { name: 'Photos and title', icon: 'camera' },
  amenities: { name: 'What comes with it', icon: 'star' },
};

/** Everything said so far, each row the way back to its step. */
export function Recap({ draft, onEdit }: { draft: OwnerListingDraft; onEdit: (step: DraftStep) => void }) {
  const c = useColors();
  return (
    <Section title="Your answers">
      <View style={[styles.card, { backgroundColor: c.page }]}>
        {EARLIER.map((step) => {
          const { name, icon } = PARTS[step];
          const line = reviewLine(step, draft) || 'Nothing added';
          return (
            <Pressable
              key={step}
              onPress={() => onEdit(step)}
              accessibilityRole="button"
              accessibilityLabel={`Edit ${name.toLowerCase()}, ${line}`}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            >
              <View style={[styles.circle, { backgroundColor: c.surface }]}>
                <Icon name={icon} size={21} color={c.ink} />
              </View>
              <View style={styles.words}>
                <Text style={[textStyles.rowTitle, { color: c.ink }]}>{name}</Text>
                <Text style={[textStyles.caption, { color: c.muted }]}>{line}</Text>
              </View>
              <Text style={[textStyles.labelSmall, styles.edit, { color: c.ink }]}>Edit</Text>
            </Pressable>
          );
        })}
      </View>
    </Section>
  );
}

const styles = StyleSheet.create({
  card: { paddingVertical: 6, paddingHorizontal: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  row: { minHeight: 64, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 12 },
  circle: { width: 42, height: 42, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1 },
  edit: { textDecorationLine: 'underline' },
  pressed: { opacity: 0.75 },
});
