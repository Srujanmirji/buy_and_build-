import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { BuyerRequirementForSeller } from '@buybuild/contracts/types';
import { ReportOrBlock } from '@/features/reveals/ReportOrBlock';
import { Badge } from '@/features/ui/Badge';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { BoardAnswer } from './BoardAnswer';
import { leadKind } from './kindArt';
import {
  boardPlaces,
  postedOn,
  priceLine,
  requirementKind,
  requirementTitle,
} from './requirementDisplay';
import { RequirementThumb } from './RequirementPicture';
import { DetailTags } from './RequirementSummary';

interface Props {
  requirement: BuyerRequirementForSeller;
  /** The board is not held to one city, so each card says its own. */
  isCityShown: boolean;
  /** Answered from this screen just now. */
  isJustSent: boolean;
  /** The sheet is the board's, so that it stays with its buyer when the cards change places. */
  onRespond: () => void;
}

/**
 * Someone else's requirement, for a lister. The buyer's number appears only
 * when the API returned it: after this lister responded, and only if the buyer
 * chose to share it. It lives in component state, never in a log or a link.
 */
export function BoardCard({ requirement, isCityShown, isJustSent, onRespond }: Props) {
  const c = useColors();
  const posted = postedOn(requirement.createdAt);
  return (
    <View style={[styles.card, { backgroundColor: c.page }]}>
      <BuyerWants requirement={requirement} isCityShown={isCityShown}>
        {posted === 'today' ? (
          <Badge label="New today" tone="tint" />
        ) : (
          <Text style={[textStyles.note, { color: c.muted }]}>Posted {posted}</Text>
        )}
      </BuyerWants>
      <BoardAnswer
        requirement={requirement}
        isJustSent={isJustSent}
        onRespond={onRespond}
        report={<ReportPost requirement={requirement} />}
      />
    </View>
  );
}

/** The picture, the price, what and where, the details as tags, and the buyer's own words. */
export function BuyerWants({
  requirement,
  isCityShown,
  children,
}: {
  requirement: BuyerRequirementForSeller;
  isCityShown: boolean;
  /** Over the price: when it was posted. */
  children?: ReactNode;
}) {
  const c = useColors();
  return (
    <>
      <View style={styles.row}>
        <RequirementThumb kind={leadKind(requirement.propertyTypes)} />
        <View style={styles.words}>
          {children}
          <Text style={[textStyles.price, { color: c.ink }]}>{priceLine(requirement)}</Text>
          <Text style={[textStyles.rowTitle, { color: c.ink }]} accessibilityRole="header">
            {requirementKind(requirement)}
          </Text>
          <Text style={[textStyles.note, { color: c.muted }]}>
            {boardPlaces(requirement, isCityShown)}
          </Text>
        </View>
      </View>
      <DetailTags requirement={requirement} />
      {requirement.note ? (
        <Text style={[textStyles.body, { color: c.ink }]}>{requirement.note}</Text>
      ) : null}
    </>
  );
}

/** A way to report it is on every post (App Review 1.2). */
export function ReportPost({
  requirement,
  onBlocked,
}: {
  requirement: BuyerRequirementForSeller;
  onBlocked?: () => void;
}) {
  const title = requirementTitle(requirement);
  return (
    <ReportOrBlock
      subject={{ kind: 'requirement', code: requirement.id }}
      about={`the post, ${title}, posted ${postedOn(requirement.createdAt)}`}
      summary={{ price: priceLine(requirement), title, kind: leadKind(requirement.propertyTypes) }}
      onBlocked={onBlocked}
    />
  );
}

const styles = StyleSheet.create({
  card: { padding: 14, gap: 10, borderRadius: radius.card, borderCurve: 'continuous' },
  row: { flexDirection: 'row', gap: 12 },
  words: { flex: 1, gap: 1 },
});
