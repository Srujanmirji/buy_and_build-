import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import type { PortfolioItem } from '@buybuild/contracts/types';
import { DisclosureRow } from '@/features/ui/DisclosureRow';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { radius } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { jobCount } from './pastWork';

/** On a business's page, only when it has added work: the way to its photos. */
export function PastWorkRow({
  listingCode,
  work,
}: {
  listingCode: string;
  work: readonly PortfolioItem[];
}) {
  const c = useColors();
  const photo = imageUri(work[0]?.imageUrl, API_BASE_URL);
  return (
    <View style={[styles.card, { backgroundColor: c.page, borderColor: c.line }]}>
      <DisclosureRow
        title="Past work"
        subtitle={jobCount(work.length)}
        size={photo === null ? 'small' : 'medium'}
        photo={photo ?? undefined}
        onPress={() => router.push(`/services/${listingCode}/work`)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 16,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
});
