import { useState } from 'react';
import { router } from 'expo-router';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import type { MyBuyerRequirement } from '@buybuild/contracts/types';
import { ReportOrBlock } from '@/features/reveals/ReportOrBlock';
import { Button } from '@/features/ui/Button';
import { StatusPill } from '@/features/ui/StatusPill';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles } from '@/lib/theme';
import { postedOn, requirementTitle } from './requirementDisplay';
import {
  CAP_MESSAGE,
  STATUS_TONES,
  STATUS_WORDS,
  canOpenAnother,
  contactLine,
  requirementActions,
  responseCountText,
  responsesNote,
} from './requirementState';
import { RequirementFacts } from './RequirementFacts';
import { describeFailure, useDeleteRequirement, useRequirementResponses, useUpdateRequirement } from './useRequirements';

interface Props {
  requirement: MyBuyerRequirement;
  /** Every requirement of this buyer, to hold the open cap before asking the API to reopen one. */
  all: readonly MyBuyerRequirement[];
}

/** One of the buyer's own requirements: its state, its responses, and what they can do about it. */
export function MyRequirementCard({ requirement, all }: Props) {
  const c = useColors();
  const [showResponses, setShowResponses] = useState(false);
  const [problem, setProblem] = useState('');
  const responses = useRequirementResponses(requirement.id, showResponses);
  const update = useUpdateRequirement();
  const remove = useDeleteRequirement();
  const actions = requirementActions(requirement.status);
  const title = requirementTitle(requirement);
  const isBusy = update.isPending || remove.isPending;

  const toggle = () => {
    if (!actions.toggle) return;
    if (actions.toggle.next === 'open' && !canOpenAnother(all)) {
      setProblem(CAP_MESSAGE);
      return;
    }
    setProblem('');
    update.mutate(
      { id: requirement.id, patch: { status: actions.toggle.next } },
      { onError: (error) => setProblem(describeFailure(error, 'Could not save your changes.')) },
    );
  };

  const confirmDelete = () =>
    Alert.alert(
      'Delete this requirement?',
      `This deletes it and ${requirement.responseCount === 1 ? 'its response' : 'its responses'} for good. To hide it from agents and keep the responses, close it instead.`,
      [
        { text: 'Keep it', style: 'cancel' },
        {
          text: 'Delete for good',
          style: 'destructive',
          onPress: () => {
            setProblem('');
            remove.mutate(requirement.id, {
              onError: (error) => setProblem(describeFailure(error, 'Could not delete your requirement.')),
            });
          },
        },
      ],
    );

  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]} accessible={false}>
      <Text style={[textStyles.headline, { color: c.ink }]} accessibilityRole="header">
        {title}
      </Text>
      <View style={styles.meta}>
        <StatusPill label={STATUS_WORDS[requirement.status]} tone={STATUS_TONES[requirement.status]} />
        <Text style={[textStyles.footnote, { color: c.muted }]}>
          Posted {postedOn(requirement.createdAt)} · {responseCountText(requirement.responseCount)}
        </Text>
      </View>
      <Text style={[textStyles.footnote, { color: c.muted }]}>{contactLine(requirement.contactPreference)}</Text>

      <RequirementFacts facts={requirement} />

      {requirement.status === 'removed' ? (
        <Text style={[textStyles.subheadline, { color: c.error }]} accessibilityRole="alert">
          Our team removed this requirement{requirement.removedReason ? `: ${requirement.removedReason}` : '.'} It cannot be changed.
        </Text>
      ) : null}

      {problem ? (
        <Text style={[textStyles.subheadline, { color: c.error }]} accessibilityRole="alert">
          {problem}
        </Text>
      ) : null}

      {requirement.responseCount === 0 && requirement.status !== 'removed' ? (
        <Text style={[textStyles.footnote, { color: c.muted }]}>
          No responses to show. We notify you when an approved agent, builder or owner responds.
        </Text>
      ) : null}

      {requirement.responseCount > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${showResponses ? 'Hide' : 'Show'} ${responseCountText(requirement.responseCount)} for ${title}`}
          accessibilityState={{ expanded: showResponses }}
          onPress={() => setShowResponses((shown) => !shown)}
          style={styles.link}
        >
          <Text style={[textStyles.headline, { color: c.actionText }]}>
            {showResponses ? 'Hide responses' : requirement.responseCount === 1 ? 'Show the response' : 'Show responses'}
          </Text>
        </Pressable>
      ) : null}

      {showResponses ? (
        <View style={styles.responses}>
          {responses.isPending ? <ActivityIndicator color={c.muted} accessibilityLabel="Loading responses" /> : null}
          {responses.error ? (
            <View accessibilityRole="alert">
              <Text style={[textStyles.subheadline, { color: c.error }]}>
                {describeFailure(responses.error, 'Could not load the responses.')}
              </Text>
              <Pressable accessibilityRole="button" onPress={() => void responses.refetch()} style={styles.link}>
                <Text style={[textStyles.headline, { color: c.actionText }]}>Try again</Text>
              </Pressable>
            </View>
          ) : null}
          {responses.data?.map((response) => (
            <View key={response.id} style={[styles.response, { backgroundColor: c.page }]}>
              <Text style={[textStyles.headline, { color: c.ink }]}>{response.responderName ?? 'A Buy N Build member'}</Text>
              <Text style={[textStyles.footnote, { color: c.muted }]}>
                {response.responderKind === 'agent' ? 'Agent or builder' : 'Owner'} · {postedOn(response.createdAt)}
              </Text>
              <Text style={[textStyles.body, { color: c.ink }]}>{response.message}</Text>
              {response.listingCode ? (
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel={`View listing ${response.listingCode}`}
                  onPress={() => router.push(`/properties/${encodeURIComponent(response.listingCode as string)}`)}
                  style={styles.link}
                >
                  <Text style={[textStyles.headline, { color: c.actionText }]}>View listing {response.listingCode}</Text>
                </Pressable>
              ) : null}
              <ReportOrBlock
                subject={{ kind: 'response', code: response.id }}
                about={`the response from ${response.responderName ?? 'A Buy N Build member'}, ${postedOn(response.createdAt)}, to ${title}`}
              />
            </View>
          ))}
          {responses.data?.length ? (
            <Text style={[textStyles.footnote, { color: c.muted }]}>{responsesNote(requirement.contactPreference)}</Text>
          ) : null}
        </View>
      ) : null}

      <View style={styles.actions}>
        {actions.canChange ? (
          <Button
            label="Change"
            variant="secondary"
            accessibilityHint={title}
            disabled={isBusy}
            onPress={() => router.push({ pathname: '/requirements/form', params: { id: requirement.id } })}
          />
        ) : null}
        {actions.toggle ? (
          <Button
            label={actions.toggle.label}
            variant="secondary"
            accessibilityHint={title}
            isLoading={update.isPending}
            disabled={isBusy}
            onPress={toggle}
          />
        ) : null}
        {actions.canDelete ? (
          <Button
            label="Delete"
            variant="destructive"
            accessibilityHint={title}
            isLoading={remove.isPending}
            disabled={isBusy}
            onPress={confirmDelete}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.card, borderCurve: 'continuous', padding: 16, gap: 10 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  link: { minHeight: minTouch, justifyContent: 'center', alignSelf: 'flex-start' },
  responses: { gap: 10 },
  response: { borderRadius: radius.control, borderCurve: 'continuous', padding: 12, gap: 4 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
