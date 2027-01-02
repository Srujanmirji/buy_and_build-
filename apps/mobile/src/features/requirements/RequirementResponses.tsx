import { useState } from 'react';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import type { MyBuyerRequirement, RequirementResponse } from '@buybuild/contracts/types';
import { useBlockedGate } from '@/features/account/BlockedSheet';
import { ReportOrBlock } from '@/features/reveals/ReportOrBlock';
import { InfoRow } from '@/features/reveals/CardParts';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { TextLink } from '@/features/ui/TextLink';
import { radius, textStyles } from '@/lib/theme';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import { AnswerSheet } from './AnswerSheet';
import { postedOn } from './requirementDisplay';
import { responsesNote, youAnswered } from './requirementState';
import { describeFailure, useRequirementResponses } from './useRequirements';

interface Props {
  requirement: MyBuyerRequirement;
  title: string;
}

/** The answers to one requirement, in its card. Responders' numbers are never returned. */
export function RequirementResponses({ requirement, title }: Props) {
  const c = useColors();
  const { data, error, isPending, refetch } = useRequirementResponses(requirement.id, true);
  const isShared = requirement.contactPreference === 'share_phone';
  // The server refuses any answer on a post our team removed.
  const canAnswer = requirement.status !== 'removed';
  // Held here, not on the card: a refetch that drops the response must not take the words with it.
  const [answering, setAnswering] = useState<RequirementResponse | null>(null);
  const [notice, setNotice] = useState('');
  useAnnounce(notice);
  const gate = useBlockedGate();

  return (
    <View>
      {isPending ? (
        <LoadingSkeleton label="Loading responses" variant="row" count={1} />
      ) : null}
      {error ? (
        <View>
          <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert">
            {describeFailure(error, 'Could not load the responses.')}
          </Text>
          <TextLink
            label="Try again"
            variant="strong"
            accessibilityLabel="Try loading the responses again"
            onPress={() => void refetch()}
          />
        </View>
      ) : null}
      {/* Every answer can be from someone since blocked: then say so rather than open on nothing. */}
      {data?.length === 0 ? (
        <Text style={[textStyles.body, { color: c.muted }]}>No responses to show.</Text>
      ) : null}
      {data?.map((response, index) => (
        <Response
          key={response.id}
          isFirst={index === 0}
          response={response}
          title={title}
          onAnswer={
            canAnswer
              ? () => {
                  if (gate.stop()) return;
                  setNotice('');
                  setAnswering(response);
                }
              : undefined
          }
        />
      ))}
      {notice ? (
        <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
          {notice}
        </Text>
      ) : null}
      {gate.sheet}
      {answering ? (
        <AnswerSheet
          requirementId={requirement.id}
          response={answering}
          onClose={() => setAnswering(null)}
          onStale={(message) => {
            setAnswering(null);
            setNotice(message);
          }}
        />
      ) : null}
      {data?.length && canAnswer ? (
        <View style={styles.note}>
          <Icon name={isShared ? 'phone' : 'lock'} size={18} color={c.ink} />
          <Text style={[textStyles.note, styles.fill, { color: c.muted }]}>
            {responsesNote(requirement.contactPreference)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

interface ResponseProps {
  response: RequirementResponse;
  title: string;
  isFirst: boolean;
  /** Left out where the server would refuse an answer. */
  onAnswer?: () => void;
}

function Response({ response, title, isFirst, onAnswer }: ResponseProps) {
  const c = useColors();
  const { id, responderName, responderKind, createdAt, message, listingCode, repliedAt, replyMessage } = response;
  const name = responderName ?? 'A Buy N Build member';
  const isAnswerable = onAnswer !== undefined && repliedAt === null;

  return (
    <View style={[styles.response, !isFirst && styles.ruled, { borderColor: c.line }]}>
      <InfoRow
        letter={name.charAt(0).toUpperCase()}
        title={name}
        note={`${responderKind === 'agent' ? 'Agent or builder' : 'Owner'}, ${postedOn(createdAt)}`}
      />
      <Text style={[textStyles.body, { color: c.ink }]}>{message}</Text>
      {repliedAt ? (
        <View style={[styles.answered, { backgroundColor: c.goodPale }]}>
          <Text style={[textStyles.noteStrong, { color: c.ink }]}>{youAnswered(repliedAt)}</Text>
          {replyMessage ? <Text style={[textStyles.body, { color: c.ink }]}>{replyMessage}</Text> : null}
        </View>
      ) : null}
      <View style={styles.links}>
        {isAnswerable ? (
          <Button label="Answer" variant="soft" size="small" accessibilityLabel={`Answer ${name}`} onPress={onAnswer} />
        ) : null}
        {listingCode ? (
          <TextLink
            label="See home"
            icon="home"
            accessibilityLabel={`See the home from ${name}, ${listingCode}`}
            onPress={() => router.push(`/properties/${encodeURIComponent(listingCode)}`)}
          />
        ) : null}
        <View style={styles.report}>
          <ReportOrBlock
            subject={{ kind: 'response', code: id }}
            about={`the response from ${name}, ${postedOn(createdAt)}, to ${title}`}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  response: { paddingTop: 4, paddingBottom: 4, gap: 6 },
  ruled: { borderTopWidth: 1 },
  answered: { padding: 12, gap: 4, borderRadius: radius.control, borderCurve: 'continuous' },
  links: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 16 },
  report: { marginLeft: 'auto' },
  note: { flexDirection: 'row', gap: 10, paddingVertical: 12 },
  fill: { flex: 1 },
});
