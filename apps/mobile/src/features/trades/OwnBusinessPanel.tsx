import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import type { PublicProvider } from '@buybuild/contracts/types';
import { DisclosureRow } from '@/features/ui/DisclosureRow';
import { Icon } from '@/features/ui/Icon';
import { useSession } from '@/lib/sessionContext';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { businessPageLabel } from './myBusinesses';
import { jobsValue } from './pastWork';
import { useInterestSummary, useMyWork } from './useOwnerPages';

/** In the card at the top of your own business page, in place of the ways to reach it. */
export function OwnBusinessNote() {
  const c = useColors();
  return (
    <View style={[styles.note, { backgroundColor: c.servicesPale }]}>
      <View style={[styles.icon, { backgroundColor: c.page }]}>
        <Icon name="eye" size={26} color={c.ink} />
      </View>
      <View style={styles.words}>
        <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
          This is your business, as customers see it
        </Text>
        <Text style={[textStyles.bodySmall, { color: c.ink }]}>
          They tap I’m interested here. You see how many, never who.
        </Text>
      </View>
    </View>
  );
}

/** What the owner can do from their own page. */
export function OwnBusinessRows({
  business,
}: {
  business: Pick<PublicProvider, 'id' | 'listingCode' | 'isVerified'>;
}) {
  const c = useColors();
  const { user } = useSession();
  const { listingCode, isVerified } = business;
  const interest = useInterestSummary(user?.id ?? null, listingCode);
  // The owner's own list: the public one is cached for a minute.
  const work = useMyWork(user?.id ?? null, business.id);
  return (
    <View style={[styles.rows, { backgroundColor: c.page, borderColor: c.line }]}>
      <DisclosureRow
        title="Interest this month"
        value={interest.data ? String(interest.data.thisMonth) : undefined}
        onPress={() => router.push(`/sell/interest/${listingCode}`)}
      />
      <View style={[styles.divided, { borderColor: c.line }]}>
        <DisclosureRow
          title="Edit details"
          onPress={() => router.push({ pathname: '/sell/service', params: { code: listingCode } })}
        />
      </View>
      <View style={[styles.divided, { borderColor: c.line }]}>
        <DisclosureRow
          title={businessPageLabel('verification', isVerified)}
          value={isVerified ? 'Verified' : undefined}
          onPress={() => router.push(`/sell/verification/${listingCode}`)}
        />
      </View>
      <View style={[styles.divided, { borderColor: c.line }]}>
        <DisclosureRow
          title="Photos of your work"
          value={jobsValue(work.data?.length)}
          onPress={() => router.push(`/sell/work/${listingCode}`)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  note: {
    flexDirection: 'row',
    gap: 14,
    padding: 16,
    borderRadius: radius.tile,
    borderCurve: 'continuous',
  },
  icon: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  words: { flex: 1, gap: 6 },
  divided: { borderTopWidth: 1 },
  rows: {
    marginTop: 16,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
});
