import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { MyBuyerRequirement } from '@buybuild/contracts/types';
import { Icon } from '@/features/ui/Icon';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { radius, textStyles, type Palette } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { CardActions } from './CardActions';
import { leadKind } from './kindArt';
import {
  asSentence,
  budgetText,
  postedOn,
  requirementLine,
  requirementTitle,
} from './requirementDisplay';
import { RequirementBanner } from './RequirementPicture';
import { RequirementResponses } from './RequirementResponses';
import { STATUS_WORDS, contactLine, responseCountText } from './requirementState';

interface Props {
  requirement: MyBuyerRequirement;
  /** Every requirement of this buyer, to hold the open cap before asking the API to reopen one. */
  all: readonly MyBuyerRequirement[];
  /** The first floats over the header and shows its responses without being asked. */
  isFirst: boolean;
  /** How far the first reaches up over the header. */
  lift: number;
}

const BANNER_HEIGHT = 132;
/** Only the upper floors of the house show in the banner, as drawn. */
const BANNER_SUNK = 52;

/** One of the buyer's own requirements: its state, its responses, and what they can do about it. */
export function MyRequirementCard({ requirement, all, isFirst, lift }: Props) {
  const c = useColors();
  const [isOpen, setOpen] = useState(false);
  const isClosed = requirement.status === 'closed';
  const hasResponses = requirement.responseCount > 0;
  const title = requirementTitle(requirement);
  const body = (
    <CardBody
      requirement={requirement}
      all={all}
      title={title}
      isLarge={isFirst}
      responses={
        isFirst || !hasResponses ? null : (
          <ResponsesToggle
            count={requirement.responseCount}
            title={title}
            isOpen={isOpen}
            onPress={() => setOpen(!isOpen)}
          />
        )
      }
    />
  );

  return (
    <View>
      {isFirst ? (
        <OverlapCard lift={lift}>{body}</OverlapCard>
      ) : isClosed ? (
        <View style={[styles.card, styles.padded, { backgroundColor: c.surface }]}>{body}</View>
      ) : (
        <View
          style={[styles.card, styles.bordered, { borderColor: c.line, backgroundColor: c.page }]}
        >
          <RequirementBanner
            kind={leadKind(requirement.propertyTypes)}
            height={BANNER_HEIGHT}
            sunk={BANNER_SUNK}
          />
          <View style={styles.padded}>{body}</View>
        </View>
      )}
      {hasResponses && (isFirst || isOpen) ? (
        <RequirementResponses requirement={requirement} title={title} isTitled={isFirst} />
      ) : null}
    </View>
  );
}

interface BodyProps {
  requirement: MyBuyerRequirement;
  all: readonly MyBuyerRequirement[];
  title: string;
  isLarge: boolean;
  /** The bar that opens the responses, on a card that does not open them itself. */
  responses: React.ReactNode;
}

/** `isOnGrey` is the closed card further down the list: everywhere else the card behind is white. */
function statusLooks(c: Palette, status: MyBuyerRequirement['status'], isOnGrey: boolean) {
  if (status === 'removed') return { backgroundColor: c.dangerPale, color: c.danger };
  if (status === 'open') return { backgroundColor: c.propertiesPale, color: c.ink };
  return { backgroundColor: isOnGrey ? c.page : c.surface, color: c.ink };
}

function CardBody({ requirement, all, title, isLarge, responses }: BodyProps) {
  const c = useColors();
  const { status, responseCount, removedReason, note, contactPreference } = requirement;
  const isRemoved = status === 'removed';
  const isOnGrey = !isLarge && status === 'closed';
  const look = statusLooks(c, status, isOnGrey);
  const budget = budgetText(
    requirement.budgetMinPaise,
    requirement.budgetMaxPaise,
    requirement.intent === 'rent',
  );
  const line = requirementLine(requirement);

  return (
    <View>
      <View style={styles.head}>
        <View style={[styles.status, { backgroundColor: look.backgroundColor }]}>
          <Text style={[textStyles.captionStrong, { color: look.color }]}>
            {STATUS_WORDS[status]}
          </Text>
        </View>
        <Text style={[textStyles.note, { color: c.muted }]}>
          Posted {postedOn(requirement.createdAt)}
        </Text>
      </View>
      <Text
        style={[textStyles.titleSmall, styles.title, { color: c.ink }]}
        accessibilityRole="header"
      >
        {title}
      </Text>
      {budget ? (
        <Text
          style={[
            status === 'closed' ? textStyles.heading : textStyles.title,
            styles.budget,
            { color: c.ink },
          ]}
        >
          {budget}
        </Text>
      ) : null}
      {line ? <Text style={[textStyles.body, styles.line, { color: c.ink }]}>{line}</Text> : null}

      {isRemoved ? (
        <View style={[styles.removed, { backgroundColor: c.dangerPale }]}>
          <Icon name="block" size={24} color={c.danger} />
          <Text style={[textStyles.label, styles.shrink, { color: c.danger }]}>
            Our team removed this requirement
            {removedReason ? `: ${asSentence(removedReason)}` : '.'} It cannot be changed.
          </Text>
        </View>
      ) : null}

      {responses ??
        (responseCount === 0 && !isRemoved ? (
          <Text style={[textStyles.label, styles.none, { color: c.ink }]}>No responses</Text>
        ) : null)}

      <CardActions
        requirement={requirement}
        all={all}
        title={title}
        fill={isOnGrey ? c.page : c.raised}
        // Drawn closer under the responses bar and the removed notice than under words.
        isClose={isRemoved || responses !== null}
      />

      {/* Not drawn, so both go under the drawn part. */}
      {note ? (
        <Text
          style={[isLarge ? textStyles.body : textStyles.bodySmall, styles.note, { color: c.ink }]}
        >
          “{note}”
        </Text>
      ) : null}
      {/* With responses, the note under them says who has the number. */}
      {responseCount === 0 && contactPreference === 'share_phone' && !isRemoved ? (
        <Text style={[textStyles.caption, styles.note, { color: c.muted }]}>
          {contactLine(contactPreference)}
        </Text>
      ) : null}
    </View>
  );
}

function ResponsesToggle({
  count,
  title,
  isOpen,
  onPress,
}: {
  count: number;
  title: string;
  isOpen: boolean;
  onPress: () => void;
}) {
  const c = useColors();
  const action = isOpen ? 'Hide responses' : 'Show responses';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${responseCountText(count)}, ${action}, ${title}`}
      accessibilityState={{ expanded: isOpen }}
      style={({ pressed }) => [
        styles.toggle,
        { backgroundColor: c.properties },
        pressed && styles.pressed,
      ]}
    >
      <Text style={[textStyles.label, { color: c.ink }]}>{responseCountText(count)}</Text>
      <View style={styles.show}>
        <Text style={[textStyles.label, { color: c.ink }]}>{action}</Text>
        <View collapsable={false} style={isOpen && styles.up}>
          <Icon name="chevronDown" size={20} color={c.ink} />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' },
  bordered: { borderWidth: 1 },
  padded: { padding: 18 },
  head: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  status: {
    minHeight: 28,
    justifyContent: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.badge,
    borderCurve: 'continuous',
  },
  title: { marginTop: 12 },
  budget: { marginTop: 6 },
  line: { marginTop: 2 },
  removed: {
    marginTop: 16,
    flexDirection: 'row',
    gap: 12,
    padding: 14,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  shrink: { flexShrink: 1 },
  none: { marginTop: 12 },
  toggle: {
    marginTop: 14,
    minHeight: 52,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 12,
    paddingHorizontal: 14,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  show: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  up: { transform: [{ rotate: '180deg' }] },
  note: { marginTop: 8 },
  pressed: { opacity: 0.75 },
});
