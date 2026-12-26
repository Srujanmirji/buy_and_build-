import { Linking, StyleSheet, View } from 'react-native';
import { IconRow } from '@/features/account/IconRow';
import { RowCard } from '@/features/account/RowCard';
import { useRevealedList } from '@/features/reveals/useReveals';
import { Button } from '@/features/ui/Button';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { dayMonth } from '@/lib/dayWords';
import { useSession } from '@/lib/sessionContext';
import { pageEdge } from '@/lib/theme';

const SHOWN = 2;

/** When services will not load: the businesses whose numbers this person was already given. Nothing without any. */
export function StillCall() {
  const { user } = useSession();
  const { page } = useRevealedList(user?.id ?? null);
  const rows = (page?.rows ?? []).filter((row) => row.kind === 'Business').slice(0, SHOWN);
  if (rows.length === 0) return null;
  return (
    <View style={styles.all}>
      <SectionTitle title="You can still call" />
      <RowCard>
        {rows.map(({ id, title, phones, revealedAt }) => (
          <IconRow
            key={id}
            icon="wrench"
            look="tint"
            title={title}
            detail={`Number opened on ${dayMonth(revealedAt, new Date())}`}
          >
            <Button
              label="Call"
              accessibilityLabel={`Call ${title}`}
              variant="soft"
              size="pill"
              onPress={() => void Linking.openURL(`tel:${phones[0]}`)}
            />
          </IconRow>
        ))}
      </RowCard>
    </View>
  );
}

const styles = StyleSheet.create({ all: { paddingHorizontal: pageEdge, gap: 12 } });
