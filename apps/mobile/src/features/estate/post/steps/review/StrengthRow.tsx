import { StyleSheet, Text, View } from 'react-native';
import { listingStrength } from '@buybuild/utils/listing-form/post-preview';
import type { OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
import { SheetRow } from '../../SheetRow';

/** How complete the listing is, as the website says beside its form, with the next things worth adding. */
export function StrengthRow({ draft, photoCount }: { draft: OwnerListingDraft; photoCount: number }) {
  const c = useColors();
  const { percent, tips } = listingStrength(draft, photoCount);
  const lines = tips.length > 0 ? tips : ['Complete. Buyers have everything they need to decide.'];
  return (
    <SheetRow title="Listing strength" value={`${percent}%`}>
      <Text style={[textStyles.title, { color: c.ink }]}>{percent}%</Text>
      <View
        style={[styles.track, { backgroundColor: c.raised }]}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Listing strength"
        accessibilityValue={{ min: 0, max: 100, now: percent }}
      >
        <View style={[styles.fill, { width: `${percent}%`, backgroundColor: c.ink }]} />
      </View>
      <View style={styles.tips}>
        {lines.map((line) => (
          <Text key={line} style={[textStyles.body, { color: c.inkSoft }]}>
            {line}
          </Text>
        ))}
      </View>
    </SheetRow>
  );
}

const styles = StyleSheet.create({
  track: { height: 4, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { height: 4 },
  tips: { gap: 8 },
});
