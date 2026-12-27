import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { router, usePathname } from 'expo-router';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { Sheet } from '@/features/ui/Sheet';
import { TextLink } from '@/features/ui/TextLink';
import { RequirementThumb } from '@/features/requirements/RequirementPicture';
import { useSession } from '@/lib/sessionContext';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
import { BlockSheet } from './BlockSheet';
import { ReportFields, useReportForm } from './ReportForm';
import { REPORT_COPY, type BlockableSubject } from './reportSubjects';

interface ReportOrBlockProps {
  subject: BlockableSubject;
  about?: string;
  /** `kind` is the property's, for its picture. */
  summary?: { price: string; title: string; kind?: string };
  /** In place of `summary`, for what has no price: who it is. */
  head?: ReactNode;
  onBlocked?: () => void;
}

/**
 * "Report or block" on property details (screen 5), a business's page, a post on
 * the requirements board and a response to a requirement (App Review 1.2). A tap
 * opens one sheet: report it to our team, or block the person behind it. Each
 * works without the other; they are told about neither.
 *
 * `about` says which one, for a screen reader, where a screen has many.
 * `summary` names it again at the top of the sheet. `onBlocked` runs once the
 * block's confirmation is left without Undo: running it sooner would take that
 * confirmation away with whatever the link sits in.
 */
export function ReportOrBlock({ subject, about, summary, head, onBlocked }: ReportOrBlockProps) {
  const copy = REPORT_COPY[subject.kind];
  const c = useColors();
  const { user } = useSession();
  const path = usePathname();
  const [isOpen, setOpen] = useState(false);
  const [isBlockOpen, setBlockOpen] = useState(false);
  const form = useReportForm(subject);
  // A page of one thing draws the link in the middle; in a card of a list it sits at the left.
  const isPageFoot =
    subject.kind === 'listing' ||
    subject.kind === 'provider' ||
    subject.kind === 'project' ||
    subject.kind === 'builder';

  const open = () =>
    user === null ? router.push(`/auth?next=${encodeURIComponent(path)}`) : setOpen(true);

  return (
    <>
      <View style={isPageFoot ? styles.centred : styles.link}>
        <TextLink
          label="Report or block"
          variant="low"
          onPress={open}
          accessibilityLabel={about ? `Report or block ${about}` : undefined}
        />
      </View>

      <Sheet
        isVisible={isOpen}
        title={
          form.receipt
            ? 'Report'
            : subject.kind === 'listing'
              ? 'Report this listing'
              : 'Report or block'
        }
        onClose={() => setOpen(false)}
      >
        {summary && !form.receipt ? (
          <View style={[styles.card, styles.summary, { backgroundColor: c.page }]} accessible>
            {summary.kind ? <RequirementThumb kind={summary.kind} /> : null}
            <View style={styles.words}>
              <Text style={[textStyles.price, { color: c.ink }]}>{summary.price}</Text>
              <Text style={[textStyles.rowTitle, { color: c.ink }]}>{summary.title}</Text>
            </View>
          </View>
        ) : null}
        {form.receipt ? null : head}
        <ReportFields form={form} onLeave={() => setOpen(false)} />
        {form.isClosed ? null : (
          <Button
            label="Send report"
            onPress={form.send}
            disabled={form.reason === null}
            isLoading={form.isSending}
          />
        )}
        {form.receipt ? (
          <Button label={copy.blockTitle} variant="secondary" onPress={() => setBlockOpen(true)} />
        ) : (
          <BlockPanel subject={subject} onPress={() => setBlockOpen(true)} />
        )}
      </Sheet>
      <BlockSheet
        isVisible={isBlockOpen}
        kind={subject.kind}
        request={{ from: subject.kind, ref: subject.code }}
        whom={copy.whom}
        onBlocked={() => setOpen(false)}
        onClose={(outcome) => {
          setBlockOpen(false);
          if (outcome === 'blocked') onBlocked?.();
        }}
      />
    </>
  );
}

/** Under the report: one line on a listing, whose dialog says what a block does; a card that says it for the rest. */
function BlockPanel({ subject, onPress }: { subject: BlockableSubject; onPress: () => void }) {
  const copy = REPORT_COPY[subject.kind];
  const c = useColors();
  const isBeside = useWindowDimensions().fontScale <= 1.3;

  if (subject.kind === 'listing') {
    return (
      <View style={[styles.row, { borderColor: c.line }]}>
        <Icon name="block" size={20} color={c.ink} />
        <Text style={[textStyles.body, styles.words, { color: c.ink }]}>
          Do not want to see this person?
        </Text>
        <TextLink label="Block" accessibilityLabel={copy.blockTitle} isAtEnd onPress={onPress} />
      </View>
    );
  }
  return (
    <View style={[styles.card, isBeside && styles.beside, { backgroundColor: c.page }]}>
      <View style={isBeside && styles.words}>
        <Text style={[textStyles.rowTitle, { color: c.ink }]} accessibilityRole="header">
          {copy.blockTitle}
        </Text>
        <Text style={[textStyles.note, { color: c.muted }]}>{copy.blockText}</Text>
      </View>
      {/* Its own box: a small button hugs the top of a row. */}
      <View>
        <Button
          label="Block"
          variant="destructive"
          size="small"
          isStretched={!isBeside}
          onPress={onPress}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  link: { alignSelf: 'flex-start' },
  centred: { alignSelf: 'center' },
  card: { padding: 14, gap: 10, borderRadius: radius.card, borderCurve: 'continuous' },
  beside: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  words: { flex: 1 },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
    paddingTop: 4,
    borderTopWidth: 1,
  },
});
