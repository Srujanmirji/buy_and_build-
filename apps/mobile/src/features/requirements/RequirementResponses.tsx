import { useState } from 'react';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import type { MyBuyerRequirement, RequirementResponse } from '@buybuild/contracts/types';
import { ReportOrBlock } from '@/features/reveals/ReportOrBlock';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { TextLink } from '@/features/ui/TextLink';
import { radius, textStyles } from '@/lib/theme';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import { AnswerSheet } from './AnswerSheet';
import { postedOn } from './requirementDisplay';
import { responseCountText, responsesNote, youAnswered } from './requirementState';
import { describeFailure, useRequirementResponses } from './useRequirements';

interface Props {
  requirement: MyBuyerRequirement;
  title: string;
  /** "2 responses" over them; left out where a bar above already says so. */
  isTitled: boolean;
}

/** The answers to one requirement, under it. Responders' numbers are never returned. */
export function RequirementResponses({ requirement, title, isTitled }: Props) {
  const c = useColors();
  const { data, error, isPending, refetch } = useRequirementResponses(requirement.id, true);
  const isShared = requirement.contactPreference === 'share_phone';
  // The server refuses any answer on a post our team removed.
  const canAnswer = requirement.status !== 'removed';
  // Held here, not on the card: a refetch that drops the response must not take the words with it.
  const [answering, setAnswering] = useState<RequirementResponse | null>(null);
  const [notice, setNotice] = useState('');
  useAnnounce(notice);

  return (
    <View style={isTitled ? styles.section : styles.under}>
      {isTitled ? (
        <Text
          style={[textStyles.titleSmall, styles.count, { color: c.ink }]}
          accessibilityRole="header"
        >
          {responseCountText(data?.length ?? requirement.responseCount)}
        </Text>
      ) : null}
      {isPending ? (
        <Text style={[textStyles.body, { color: c.muted }]} accessibilityRole="progressbar">
          Loading responses
        </Text>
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
      {/* Every answer can be from someone since blocked: then there is nothing to draw. */}
      {data?.map((response) => (
        <Response
          key={response.id}
          response={response}
          title={title}
          onAnswer={
            canAnswer
              ? () => {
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
          <Icon name={isShared ? 'phone' : 'lock'} size={22} color={c.ink} />
          <Text style={[textStyles.bodySmall, styles.shrink, { color: c.ink }]}>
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
  /** Left out where the server would refuse an answer. */
  onAnswer?: () => void;
}

function Response({ response, title, onAnswer }: ResponseProps) {
  const c = useColors();
  const { id, responderName, responderKind, createdAt, message, listingCode, repliedAt, replyMessage } = response;
  const name = responderName ?? 'A Buy N Build member';
  const isAnswerable = onAnswer !== undefined && repliedAt === null;

  return (
    <View style={[styles.card, { borderColor: c.line, backgroundColor: c.page }]}>
      <View style={styles.head}>
        <View style={styles.shrink}>
          <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
            {name}
          </Text>
          <Text style={[textStyles.note, { color: c.muted }]}>
            {responderKind === 'agent' ? 'Agent or builder' : 'Owner'}
          </Text>
        </View>
        <Text style={[textStyles.note, { color: c.muted }]}>{postedOn(createdAt)}</Text>
      </View>
      <View style={[styles.bubble, { backgroundColor: c.propertiesPale }]}>
        <Text style={[textStyles.body, { color: c.ink }]}>{message}</Text>
      </View>
      {repliedAt ? (
        <View style={styles.answered}>
          <Text style={[textStyles.noteStrong, { color: c.ink }]}>{youAnswered(repliedAt)}</Text>
          {replyMessage ? <Text style={[textStyles.body, { color: c.ink }]}>{replyMessage}</Text> : null}
        </View>
      ) : null}
      <View style={[styles.links, !listingCode && !isAnswerable && styles.alone]}>
        {isAnswerable ? (
          <View style={styles.see}>
            <Button label="Answer" variant="dark" accessibilityLabel={`Answer ${name}`} onPress={onAnswer} />
          </View>
        ) : null}
        {listingCode ? (
          <View style={styles.see}>
            <Button
              label="See listing"
              variant="secondary"
              accessibilityLabel={`See the listing from ${name}, ${listingCode}`}
              onPress={() => router.push(`/properties/${encodeURIComponent(listingCode)}`)}
            />
          </View>
        ) : null}
        <ReportOrBlock
          subject={{ kind: 'response', code: id }}
          about={`the response from ${name}, ${postedOn(createdAt)}, to ${title}`}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 24, marginBottom: 12, gap: 12 },
  under: { marginTop: 12, gap: 12 },
  // 48 high, as the drawn title row, with 6 more before the first card.
  count: { marginTop: 8, marginBottom: 4 },
  card: { padding: 16, borderWidth: 1, borderRadius: radius.card, borderCurve: 'continuous' },
  head: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  bubble: {
    marginTop: 10,
    marginBottom: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: radius.control,
    borderTopLeftRadius: 4,
    borderCurve: 'continuous',
  },
  answered: { marginBottom: 14, gap: 4 },
  links: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 16 },
  alone: { marginTop: -8 },
  see: { flexGrow: 1, flexBasis: 160 },
  note: { flexDirection: 'row', gap: 14, paddingHorizontal: 4 },
  shrink: { flexShrink: 1 },
});
