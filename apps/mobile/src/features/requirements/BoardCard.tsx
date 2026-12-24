import { StyleSheet, Text, View } from 'react-native';
import type { BuyerRequirementForSeller } from '@buybuild/contracts/types';
import { ReportOrBlock } from '@/features/reveals/ReportOrBlock';
import { Badge } from '@/features/ui/Badge';
import { displayMaxScale, radius, shadows, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { BoardAnswer } from './BoardAnswer';
import { leadKind } from './kindArt';
import {
  askingPrice,
  boardPlaces,
  detailsLine,
  postedOn,
  priceLine,
  requirementDetails,
  requirementKind,
  requirementTitle,
} from './requirementDisplay';
import { RequirementBanner, RequirementThumb } from './RequirementPicture';

interface Props {
  requirement: BuyerRequirementForSeller;
  /** The first on the board is drawn large, with its picture. */
  isFirst: boolean;
  /** The board is not held to one city, so each card says its own. */
  isCityShown: boolean;
  /** Answered from this screen just now. */
  isJustSent: boolean;
  /** The sheet is the board's, so that it stays with its buyer when the cards change places. */
  onRespond: () => void;
}

/** A cut-out house is drawn taller than a photo. */
const CUT_OUT_HEIGHT = 186;
const PHOTO_HEIGHT = 148;

/**
 * Someone else's requirement, for a lister. The buyer's number appears only
 * when the API returned it: after this lister responded, and only if the buyer
 * chose to share it. It lives in component state, never in a log or a link.
 */
export function BoardCard({ requirement, isFirst, isCityShown, isJustSent, onRespond }: Props) {
  const c = useColors();
  const title = requirementTitle(requirement);
  const { budget, isMonthly } = askingPrice(requirement);
  const posted = postedOn(requirement.createdAt);

  const answer = (
    <BoardAnswer
      requirement={requirement}
      isFirst={isFirst}
      isJustSent={isJustSent}
      onRespond={onRespond}
    />
  );
  // Not on every board drawing, but on every card: a way to report it is required.
  const report = (
    <View style={styles.report}>
      <ReportOrBlock
        subject={{ kind: 'requirement', code: requirement.id }}
        about={`the post, ${title}, posted ${posted}`}
        summary={{ price: priceLine(requirement), title }}
      />
    </View>
  );
  const props = { requirement, budget, isMonthly, isCityShown };

  return (
    <View
      style={[
        styles.card,
        isFirst
          ? [styles.first, { backgroundColor: c.page }]
          : [styles.plain, { backgroundColor: c.page, borderColor: c.line }],
      ]}
    >
      {isFirst ? (
        <LeadWords {...props} answer={answer} report={report} />
      ) : (
        <PostWords {...props} answer={answer} report={report} />
      )}
    </View>
  );
}

interface WordsProps {
  requirement: BuyerRequirementForSeller;
  budget: string;
  isMonthly: boolean;
  isCityShown: boolean;
  answer: React.ReactNode;
  report: React.ReactNode;
}

function Note({ note }: { note?: string }) {
  const c = useColors();
  return note ? (
    <Text style={[textStyles.bodySmall, styles.note, { color: c.ink }]}>“{note}”</Text>
  ) : null;
}

/** The first card: picture, price, what and where, the details as labels. */
function LeadWords({ requirement, budget, isMonthly, isCityShown, answer, report }: WordsProps) {
  const c = useColors();
  const kind = leadKind(requirement.propertyTypes);
  const isCutOut = kind === 'villa' || kind === 'independent_house';
  const isToday = postedOn(requirement.createdAt) === 'today';
  const details = requirementDetails(requirement);

  return (
    <>
      <View>
        <RequirementBanner kind={kind} height={isCutOut ? CUT_OUT_HEIGHT : PHOTO_HEIGHT} />
        {isToday ? (
          <View style={styles.badge}>
            <Badge label="New today" />
          </View>
        ) : null}
      </View>
      <View style={styles.body}>
        {isToday ? null : (
          <Text style={[textStyles.note, { color: c.muted }]}>
            Posted {postedOn(requirement.createdAt)}
          </Text>
        )}
        <View style={styles.price} accessible>
          <Text
            style={[
              isMonthly ? textStyles.title : textStyles.pageTitle,
              styles.shrink,
              { color: c.ink },
            ]}
            maxFontSizeMultiplier={displayMaxScale}
          >
            {budget}
          </Text>
          {isMonthly ? <Text style={[textStyles.bodySmall, { color: c.ink }]}>a month</Text> : null}
        </View>
        <Text style={[textStyles.label, styles.line, { color: c.ink }]} accessibilityRole="header">
          {requirementKind(requirement)}
        </Text>
        <Text style={[textStyles.body, { color: c.muted }]}>
          {boardPlaces(requirement, isCityShown)}
        </Text>
        {details.length > 0 ? (
          <View style={styles.details}>
            {details.map((detail) => (
              <Badge key={detail} label={detail} tone="properties" />
            ))}
          </View>
        ) : null}
        <Note note={requirement.note} />
        <View style={styles.leadAnswer}>{answer}</View>
        {report}
      </View>
    </>
  );
}

/** Every other card: the words beside a small picture. */
function PostWords({ requirement, budget, isMonthly, isCityShown, answer, report }: WordsProps) {
  const c = useColors();
  const details = detailsLine(requirement);

  return (
    <>
      <View style={styles.row}>
        <View style={styles.words}>
          <Text style={[textStyles.note, { color: c.muted }]}>
            {postedOn(requirement.createdAt) === 'today'
              ? 'Posted today'
              : postedOn(requirement.createdAt)}
          </Text>
          <View accessible>
            <Text style={[textStyles.heading, { color: c.ink }]}>{budget}</Text>
            {isMonthly ? <Text style={[textStyles.note, { color: c.ink }]}>a month</Text> : null}
          </View>
          <Text
            style={[textStyles.label, styles.line, { color: c.ink }]}
            accessibilityRole="header"
          >
            {requirementKind(requirement)}
          </Text>
          <Text style={[textStyles.bodySmall, styles.line, { color: c.muted }]}>
            {boardPlaces(requirement, isCityShown)}
          </Text>
          {details ? (
            <Text style={[textStyles.bodySmall, { color: c.muted }]}>{details}</Text>
          ) : null}
        </View>
        <RequirementThumb kind={leadKind(requirement.propertyTypes)} />
      </View>
      <Note note={requirement.note} />
      <View style={styles.postAnswer}>{answer}</View>
      {report}
    </>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, borderCurve: 'continuous' },
  first: { overflow: 'hidden', boxShadow: shadows.card },
  plain: { paddingHorizontal: 14, paddingTop: 14, paddingBottom: 2, borderWidth: 1 },
  badge: { position: 'absolute', left: 14, top: 14 },
  body: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 2 },
  price: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 6 },
  shrink: { flexShrink: 1 },
  line: { marginTop: 2 },
  details: { marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  note: { marginTop: 8 },
  leadAnswer: { marginTop: 16 },
  row: { flexDirection: 'row', gap: 14 },
  words: { flex: 1 },
  postAnswer: { marginTop: 12 },
  report: { alignSelf: 'center' },
});
