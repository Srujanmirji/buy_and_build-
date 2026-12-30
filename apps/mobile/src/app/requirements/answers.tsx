import { useNavigation } from 'expo-router';
import { FlatList, Linking, StyleSheet, Text, View } from 'react-native';
import type { RequirementAnswer } from '@buybuild/contracts/types';
import { RefreshError } from '@/features/estate/RefreshError';
import { BoardNothing } from '@/features/requirements/BoardNothing';
import { postedOn, requirementTitle } from '@/features/requirements/requirementDisplay';
import { describeFailure, useRequirementAnswers } from '@/features/requirements/useRequirements';
import { InfoRow } from '@/features/reveals/CardParts';
import { formatPhone } from '@/features/reveals/contactState';
import { Button } from '@/features/ui/Button';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { PullToRefresh } from '@/features/ui/PullToRefresh';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { useSession } from '@/lib/sessionContext';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';

const PAGE_END = 32;
const TITLE = 'Buyers who answered you';

/**
 * Buyers who answered what this person sent them, each with a number to call.
 * The number is shown here and nowhere else. The server returns at most 50,
 * so there is nothing more to load.
 */
export default function Answers() {
  const c = useColors();
  const bottomInset = useBottomInset();
  const { user } = useSession();
  // `merge` keeps the filters of a board already underneath.
  const navigation = useNavigation<{ popTo: (name: string, params?: object, options?: { merge: boolean }) => void }>();
  const answers = useRequirementAnswers(user?.id ?? null);

  const empty = () => {
    if (answers.isPending) {
      return (
        <View style={styles.edges}>
          <LoadingSkeleton label="Loading answers" variant="row" />
        </View>
      );
    }
    if (answers.error) {
      return (
        <LoadFailed
          error={answers.error}
          title="Couldn’t load the answers"
          message={describeFailure(answers.error, 'Could not load the answers.')}
          onRetry={() => void answers.refetch()}
        />
      );
    }
    return (
      <BoardNothing
        icon="message"
        title="No answers yet"
        message="When a buyer you responded to answers you, their name and number appear here."
        action={{ label: 'See the board', onPress: () => navigation.popTo('board', undefined, { merge: true }) }}
      />
    );
  };

  return (
    <>
      <FlatList
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: c.surface }}
        contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + bottomInset }]}
        data={answers.data ?? []}
        keyExtractor={(answer) => answer.responseId}
        renderItem={({ item }) => <Answer answer={item} />}
        ListHeaderComponent={
          <>
            <ScreenHeader leading="back" title={TITLE} />
            {answers.error && answers.data ? (
              <View style={styles.edges}>
                <RefreshError
                  message={describeFailure(answers.error, 'Could not refresh.')}
                  onRetry={() => void answers.refetch()}
                />
              </View>
            ) : null}
          </>
        }
        ListEmptyComponent={empty}
        refreshControl={
          <PullToRefresh
            onRefresh={() => answers.refetch()}
          />
        }
      />
      <StatusBarCover />
    </>
  );
}

function Answer({ answer }: { answer: RequirementAnswer }) {
  const c = useColors();
  const name = answer.buyerName ?? 'A buyer';

  return (
    <View style={[styles.card, { backgroundColor: c.page }]}>
      <InfoRow
        letter={name.charAt(0).toUpperCase()}
        title={name}
        note={`Answered ${postedOn(answer.repliedAt)}`}
      />
      <Text style={[textStyles.rowTitle, { color: c.ink }]}>{requirementTitle(answer)}</Text>
      {answer.message ? <Text style={[textStyles.body, { color: c.ink }]}>{answer.message}</Text> : null}
      <Text style={[textStyles.title, { color: c.ink }]} selectable>
        {formatPhone(answer.buyerPhone)}
      </Text>
      <Button
        label="Call"
        variant="soft"
        accessibilityLabel={`Call ${name}`}
        onPress={() => void Linking.openURL(`tel:${answer.buyerPhone}`)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1 },
  edges: { paddingHorizontal: pageEdge, paddingTop: 16 },
  card: {
    marginTop: 12,
    marginHorizontal: pageEdge,
    padding: 14,
    gap: 8,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
});
