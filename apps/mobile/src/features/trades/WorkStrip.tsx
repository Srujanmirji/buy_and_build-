import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import type { OwnProvider } from '@buybuild/contracts/types';
import { Photo } from '@/features/ui/Photo';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { useSession } from '@/lib/sessionContext';
import { radius, scale } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { useMyWork } from './useOwnerPages';

/** On "Edit your business": a glance at the jobs on its page, and the way to change them. */
export function WorkStrip({ business }: { business: OwnProvider }) {
  const c = useColors();
  const { user } = useSession();
  const { data } = useMyWork(user?.id ?? null, business.id);
  const photos = (data ?? []).filter((job) => job.imageUrl !== '').slice(0, 3);
  return (
    <View style={styles.all}>
      <SectionTitle
        title="Photos of your work"
        variant="heading"
        action={{
          label: 'Add or remove',
          onPress: () => router.push(`/sell/work/${business.listingCode}`),
          accessibilityLabel: 'Add or remove photos of your work',
        }}
      />
      {photos.length > 0 ? (
        <View style={styles.row}>
          {photos.map((job) => (
            <View
              key={job.id}
              style={styles.tile}
              accessible
              accessibilityRole="image"
              accessibilityLabel={job.title}
            >
              <Photo source={imageUri(job.imageUrl, API_BASE_URL)} emptyColor={c.servicesPale} />
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  all: { gap: 8 },
  row: { flexDirection: 'row', gap: 8 },
  tile: {
    flex: 1,
    height: 100 * scale,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
});
