import { useState, type ReactNode } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { PhotoSourceSheet } from '@/features/ui/PhotoSourceSheet';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { StickyAction } from '@/features/ui/StickyAction';
import { UploadProgress } from '@/features/ui/UploadProgress';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { DOCUMENT_KINDS } from '../../documents';
import { FieldError } from '../../fields';
import { Block, Section, TipCard } from '../../parts';
import { WizardHeader } from '../../WizardHeader';
import type { Documents } from './ProofRow';
import { TipRow } from './StrengthCard';

/** "Verification documents": what is on file for this draft, and the way to add to it. */
interface DocumentsPageProps {
  proof: Documents;
  steps: number;
  /** Back to the review. */
  onClose: () => void;
  /** The cross: out of the posting form, as on every step. */
  onLeave: () => void;
}

export function DocumentsPage({ proof, steps, onClose, onLeave }: DocumentsPageProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { documents } = proof;
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
  const { isScrolled, scrolling } = useScrolled();
  // Which kind of paper is being added; the camera or the library is asked next.
  const [paper, setPaper] = useState<(typeof DOCUMENT_KINDS)[number] | null>(null);
  const [isAdding, setAdding] = useState(false);
  const add = (kind: (typeof DOCUMENT_KINDS)[number]) => {
    setPaper(kind);
    setAdding(true);
  };

  return (
    <View style={[styles.screen, { backgroundColor: c.surface }]}>
      <ScrollView
        {...scrolling}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.page}
      >
        <WizardHeader
          bar="Post a property"
          onClose={onLeave}
          progress={{ step: steps, total: steps, name: 'Documents' }}
          title="Show us it is yours"
          lead="Our team reads the papers you add. You can also skip this and add them later."
        />
        <View style={[sides, styles.cards]}>
          {documents.isPending ? (
            <ActivityIndicator accessibilityLabel="Loading your documents" color={c.muted} />
          ) : null}
          {documents.isError ? (
            <Block>
              <FieldError
                message={
                  documents.error instanceof Error
                    ? documents.error.message
                    : 'Could not load your documents.'
                }
                isLive
              />
              <Button
                label="Try again"
                variant="secondary"
                onPress={() => void documents.refetch()}
              />
            </Block>
          ) : null}
          {documents.isSuccess
            ? DOCUMENT_KINDS.map((each) => (
                <Document key={each.kind} proof={proof} {...each} onAdd={() => add(each)} />
              ))
            : null}
          <Section title="A good photo of a paper">
            <Block>
              <TipRow
                icon="check"
                title="All four corners showing"
                detail="Lay it flat and shoot from above"
              />
              <TipRow
                icon="check"
                title="Every word easy to read"
                detail="Use daylight, with no shadow or flash"
              />
              <TipRow
                icon="image"
                title="Photos and scans, up to 8 MB"
                detail="For a PDF, use our website"
              />
            </Block>
          </Section>
          <TipCard icon="lock" title="Kept private" tone="plain">
            Only you and our review team can open these. Buyers never see them.
          </TipCard>
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} />
      <PhotoSourceSheet
        isVisible={isAdding}
        title={paper ? `Add ${paper.label.toLowerCase()}` : ''}
        note="Photos and scans only, up to 8 MB each once compressed."
        onPick={async (from) => paper && proof.pick(paper.kind, paper.label, from)}
        onClose={() => setAdding(false)}
      />
      <StickyAction>
        <Button label="Back to review" onPress={onClose} />
      </StickyAction>
    </View>
  );
}

type DocumentProps = (typeof DOCUMENT_KINDS)[number] & { proof: Documents; onAdd: () => void };

/** One kind of document: what it is, the file on record, and Add or Replace. */
function Document({ proof, kind, label, hint, onAdd }: DocumentProps) {
  const c = useColors();
  const { documents, busy, isPreparing, problems, failed, send, percent, cancel } = proof;
  const existing = documents.data?.find((row) => row.kind === kind);
  const retry = failed[kind];

  return (
    <Block>
      <View style={styles.name}>
        <SectionTitle title={label} variant="heading" />
        <Text style={[textStyles.bodySmall, { color: c.muted }]}>{hint}</Text>
      </View>
      {existing ? (
        <OnFile
          name={existing.fileName}
          date={new Date(existing.uploadedAt).toLocaleDateString('en-IN', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          })}
        >
          <Button
            label="Replace"
            accessibilityLabel={`Replace ${label.toLowerCase()}`}
            accessibilityHint="Adds a photo of this paper"
            size="small"
            variant="secondary"
            onPress={onAdd}
            isLoading={busy === kind}
            disabled={busy !== null}
          />
        </OnFile>
      ) : null}
      {busy === kind && !isPreparing && percent !== null ? (
        <UploadProgress percent={percent} onCancel={cancel} />
      ) : busy === kind ? (
        <Text style={[textStyles.caption, { color: c.muted }]} accessibilityLiveRegion="polite">
          {isPreparing ? 'Preparing…' : 'Uploading…'}
        </Text>
      ) : null}
      <FieldError message={problems[kind]} isLive />
      {existing ? null : (
        <Button
          label={`Add ${label.toLowerCase()}`}
          variant="dashed"
          icon="plus"
          onPress={onAdd}
          isLoading={busy === kind}
          disabled={busy !== null}
          accessibilityHint="Adds a photo of this paper"
        />
      )}
      {retry ? (
        <Button
          label="Try that file again"
          variant="dark"
          onPress={() => void send(kind, label, retry)}
          disabled={busy !== null}
        />
      ) : null}
    </Block>
  );
}

/** The file on record, with Replace beside it. */
function OnFile({ name, date, children }: { name: string; date: string; children: ReactNode }) {
  const c = useColors();
  return (
    <View style={[styles.onFile, { backgroundColor: c.tint }]}>
      <View style={[styles.sheet, { backgroundColor: c.page }]}>
        <Icon name="document" size={22} color={c.ink} />
      </View>
      <View
        style={styles.file}
        accessible
        accessibilityLabel={`On file: ${name}, uploaded ${date}`}
      >
        <View style={styles.added}>
          <Icon name="check" size={16} color={c.good} />
          <Text style={[textStyles.captionStrong, { color: c.good }]}>Added</Text>
        </View>
        <Text style={[textStyles.rowTitle, { color: c.ink }]}>{name}</Text>
        <Text style={[textStyles.caption, { color: c.ink }]}>{date}</Text>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingBottom: 32 },
  cards: { gap: 12 },
  name: { gap: 4 },
  added: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  onFile: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  sheet: {
    width: 48,
    height: 60,
    borderRadius: radius.checkbox,
    alignItems: 'center',
    justifyContent: 'center',
  },
  file: { flex: 1, minWidth: 110 },
});
