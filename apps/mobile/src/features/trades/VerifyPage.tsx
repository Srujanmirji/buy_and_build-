import { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type {
  OwnProvider,
  ProviderCheckKind,
  ProviderVerificationCheck,
  ProviderVerificationChecks,
} from '@buybuild/contracts/types';
import { RefreshError } from '@/features/estate/RefreshError';
import { Icon } from '@/features/ui/Icon';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { useFieldInView } from '@/features/ui/useFieldInView';
import { useSession } from '@/lib/sessionContext';
import { pageEdge, radius, refreshColors, textStyles } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';
import { useKeyboardCover } from '@/lib/useKeyboardInset';
import { CheckCard } from './CheckCard';
import { badgeRule, leadKind, orderedKinds } from './checkRules';
import { businessPageLabel } from './myBusinesses';
import { backToBusiness } from './OwnedBusiness';
import { useChecks } from './useOwnerPages';

/** The papers our team checks: what each piece is, and where it stands. No badge is promised: the app shows none on a tradesperson. */
export function VerifyPage({ business }: { business: OwnProvider }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const bottom = useBottomInset();
  const cover = useKeyboardCover();
  const fieldInView = useFieldInView(cover > 0);
  const queryClient = useQueryClient();
  const { user } = useSession();
  const userId = user?.id ?? null;
  const { data, error, refetch, isRefetching } = useChecks(userId, business.id);
  // Null: the form that is owed opens by itself.
  const [chosen, setChosen] = useState<ProviderCheckKind | null>(null);
  const [justSent, setJustSent] = useState<ProviderCheckKind | null>(null);
  const [isSending, setSending] = useState(false);
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };

  /** Shown at once, then loaded again for the badge it may have changed. */
  const sent = (saved: ProviderVerificationCheck) => {
    const key = ['checks', userId, business.id];
    queryClient.setQueryData<ProviderVerificationChecks>(key, (now) =>
      now ? { ...now, checks: [...now.checks.filter((x) => x.kind !== saved.kind), saved] } : now,
    );
    setChosen(null);
    setJustSent(saved.kind);
    void queryClient.invalidateQueries({ queryKey: key });
    void queryClient.invalidateQueries({ queryKey: ['my-providers'] });
    void queryClient.invalidateQueries({ queryKey: ['provider'] });
  };

  const card = (summary: ProviderVerificationChecks, kind: ProviderCheckKind) => {
    const lead = leadKind(summary);
    return (
      <CheckCard
        providerId={business.id}
        kind={kind}
        check={summary.checks.find((check) => check.kind === kind)}
        isOpen={(chosen ?? lead) === kind}
        canCancel={chosen === kind && kind !== lead}
        isJustSent={justSent === kind}
        isBusy={isSending}
        onSending={(sending) => {
          // Held open: opening another, or a reload, would unmount the form mid-send.
          if (sending) setChosen(kind);
          setSending(sending);
        }}
        onOpen={() => {
          setJustSent(null);
          setChosen(kind);
        }}
        onCancel={() => setChosen(null)}
        onSent={sent}
        onFocus={fieldInView.onLayout}
      />
    );
  };

  const content = () => {
    if (!data) {
      return error ? (
        <LoadFailed
          error={error}
          title="Couldn’t load your checks"
          onRetry={() => void refetch()}
        />
      ) : (
        <View style={[styles.loading, sides]}>
          <LoadingSkeleton label="Loading your checks" variant="row" />
        </View>
      );
    }
    const [first, ...rest] = orderedKinds(data);
    return (
      <View style={[styles.cards, sides]}>
        {first ? (
          <OverlapCard key={first}>
            {card(data, first)}
          </OverlapCard>
        ) : null}
        {rest.map((kind) => (
          <View key={kind} style={[styles.card, { backgroundColor: c.page }]}>
            {card(data, kind)}
          </View>
        ))}
        {error ? <RefreshError message={error.message} onRetry={() => void refetch()} /> : null}
        <View style={[styles.private, { backgroundColor: c.tint }]}>
          <Icon name="lock" size={24} color={c.ink} />
          <Text style={[textStyles.bodySmall, styles.grow, { color: c.ink }]}>
            Only you and our team can open these files. A new file puts that check back with our
            team.
          </Text>
        </View>
      </View>
    );
  };

  return (
    <View style={[styles.screen, { backgroundColor: c.surface, paddingBottom: cover }]}>
      <ScrollView
        {...fieldInView}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={{ paddingBottom: 24 + bottom }}
        refreshControl={
          <RefreshControl
            {...refreshColors}
            refreshing={isRefetching}
            onRefresh={() => void refetch()}
          />
        }
      >
        <ScreenHeader
          leading="back"
          onLeading={backToBusiness}
          title={businessPageLabel('verification', data?.isVerified ?? false)}
          subtitle={
            data?.isVerified
              ? 'Our team has checked your papers.'
              : data
                ? `Our team checks ${badgeRule(data.kinds)}.`
                : undefined
          }
        />
        {content()}
      </ScrollView>
      <StatusBarCover />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  loading: { paddingTop: 24 },
  cards: { gap: 12 },
  card: { padding: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  private: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  grow: { flex: 1 },
});
