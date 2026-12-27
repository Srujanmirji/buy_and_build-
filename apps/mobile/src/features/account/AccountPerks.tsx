import { StyleSheet, View } from 'react-native';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { usePremium } from '@/features/premium/useMembership';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { IconRow } from './IconRow';
import { RowCard } from './RowCard';

/** What signing in is for: under the sign-in form, and on Account signed out. */
export function AccountPerks({ title }: { title: string }) {
  const free = usePremium().data?.freeMonthlyReveals;
  return (
    <View style={styles.section}>
      <SectionTitle title={title} />
      <RowCard>
        <IconRow icon="phone" title="Call owners yourself" detail={free ? `${free} free numbers every month` : undefined} />
        <IconRow icon="heart" title="Save homes and searches" detail="On this phone and our website" />
        {MATERIALS_ORDERING ? (
          <IconRow icon="lorry" title="Order materials" detail="Brought to your site" />
        ) : (
          <IconRow icon="lorry" title="Ask shops for materials" detail="And keep what you asked" />
        )}
        <IconRow icon="plus" title="Post your property" detail="It is free" />
      </RowCard>
    </View>
  );
}

const styles = StyleSheet.create({ section: { gap: 10 } });
