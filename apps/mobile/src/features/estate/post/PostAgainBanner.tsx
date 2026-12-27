import { StyleSheet, Text, View } from 'react-native';
import { Badge } from '@/features/ui/Badge';
import { Icon, type IconName } from '@/features/ui/Icon';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { useSession } from '@/lib/sessionContext';
import { OwnPhoto } from '../OwnPhoto';
import { useMyListings } from '../useListings';
import type { PostAgainNotice } from './editFlow';
import { TipCard } from './parts';

interface PostAgainBannerProps {
  notice: PostAgainNotice;
  /** The property, from the copied answers. */
  name: string;
}

/**
 * The first card of a draft started by Post again: which listing the answers
 * came from, that its photos are not copied, and why our team took it down when
 * it did.
 */
export function PostAgainBanner({ notice, name }: PostAgainBannerProps) {
  const c = useColors();
  const { user } = useSession();
  const old = useMyListings(user?.id ?? null).data?.find(
    (row) => row.listingCode === notice.listingCode,
  );
  const photo = imageUri(old?.coverImageUrl, API_BASE_URL);
  return (
    <>
      <View
        style={[styles.card, { backgroundColor: c.page }]}
        accessible
        accessibilityRole="summary"
      >
        <View style={[styles.what, { borderBottomColor: c.line }]}>
          {photo ? (
            <View style={styles.photo}>
              <OwnPhoto url={photo} isThumb />
            </View>
          ) : null}
          <View style={styles.name}>
            <Text style={[textStyles.rowTitle, { color: c.ink }]}>{name}</Text>
            <Text style={[textStyles.caption, { color: c.muted }]}>
              Old listing {notice.listingCode}
            </Text>
            {notice.reason ? <Badge label="Taken down" tone="danger" /> : null}
          </View>
        </View>
        <Line icon="check" isDone>
          Your answers are copied here
        </Line>
        <Line icon="camera">Photos stay with the old listing, so please add them again</Line>
      </View>
      {notice.reason ? (
        <TipCard icon="warning" tone="danger" title="Why it was taken down">
          {notice.reason}
        </TipCard>
      ) : null}
    </>
  );
}

function Line({
  icon,
  isDone = false,
  children,
}: {
  icon: IconName;
  isDone?: boolean;
  children: string;
}) {
  const c = useColors();
  return (
    <View style={styles.line}>
      <View style={[styles.plate, { backgroundColor: isDone ? c.goodPale : c.tint }]}>
        <Icon name={icon} size={20} color={isDone ? c.good : c.ink} />
      </View>
      <Text style={[textStyles.body, styles.words, { color: c.ink }]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 14, gap: 12, borderRadius: radius.card, borderCurve: 'continuous' },
  what: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingBottom: 14,
    borderBottomWidth: 1,
  },
  photo: {
    width: 84,
    height: 84,
    overflow: 'hidden',
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  name: { flex: 1, gap: 4, alignItems: 'flex-start' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  plate: {
    width: 42,
    height: 42,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: { flex: 1 },
});
