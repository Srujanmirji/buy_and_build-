import { StyleSheet, View } from 'react-native';
import type { OwnProvider } from '@buybuild/contracts/types';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { useSession } from '@/lib/sessionContext';
import { Figures } from './Figures';
import { useInterestSummary } from './useOwnerPages';

/** How many are interested in one live business. Nothing until the counts are in: its Interest page has the errors. */
export function BusinessWeek({ business }: { business: OwnProvider }) {
  const { user } = useSession();
  const { data } = useInterestSummary(user?.id ?? null, business.listingCode);
  if (!data) return null;
  return (
    <View style={styles.all}>
      <SectionTitle title={`Interest in ${business.businessName}`} />
      <OverlapCard>
        <Figures
          figures={[
            { value: data.today, label: 'last 24 hours' },
            { value: data.thisWeek, label: 'this week' },
            { value: data.thisMonth, label: 'this month' },
          ]}
        />
      </OverlapCard>
    </View>
  );
}

const styles = StyleSheet.create({ all: { marginTop: 8 } });
