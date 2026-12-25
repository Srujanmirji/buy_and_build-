import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/features/ui/Button';
import { Icon, type IconName } from '@/features/ui/Icon';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { PhotoSourceSheet } from '@/features/ui/PhotoSourceSheet';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { StickyAction } from '@/features/ui/StickyAction';
import { pageEdge, radius, shadows, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { DOCUMENT_KINDS } from '../../documents';
import { FieldError } from '../../fields';
import { WizardHeader } from '../../WizardHeader';
import type { Documents } from './ProofRow';

/** How far the first card reaches up into the header. */
const LIFT = 72;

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
  const [first, ...others] = DOCUMENT_KINDS;
  const { isScrolled, scrolling } = useScrolled();
  // Which kind of paper is being added; the camera or the library is asked next.
  const [paper, setPaper] = useState<(typeof DOCUMENT_KINDS)[number] | null>(null);
  const [isAdding, setAdding] = useState(false);
  const add = (kind: (typeof DOCUMENT_KINDS)[number]) => {
    setPaper(kind);
    setAdding(true);
  };

  return (
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      <ScrollView {...scrolling} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.page}>
        <WizardHeader
          title="Verification documents"
          lead="Only you and our review team can open these."
          step={steps}
          total={steps}
          overlap={LIFT}
          onBack={onClose}
          onClose={onLeave}
        />
        <View style={sides}>
          <OverlapCard lift={LIFT}>
            {documents.isPending ? <ActivityIndicator accessibilityLabel="Loading your documents" color={c.muted} /> : null}
            {documents.isError ? (
              <View style={styles.document}>
                <FieldError message={documents.error instanceof Error ? documents.error.message : 'Could not load your documents.'} isLive />
                <Button label="Try again" variant="secondary" onPress={() => void documents.refetch()} />
              </View>
            ) : null}
            {documents.isSuccess && first ? <Document proof={proof} isFirst {...first} onAdd={() => add(first)} /> : null}
          </OverlapCard>
          <View style={styles.rest}>
            {documents.isSuccess
              ? others.map((other) => (
                  <View key={other.kind} style={[styles.outlined, { borderColor: c.line }]}>
                    <Document proof={proof} {...other} onAdd={() => add(other)} />
                  </View>
                ))
              : null}
            <Line icon="star">A listing with proof on file can earn the Verified badge.</Line>
            <Line icon="camera">Photos and scans only here, up to 8 MB each once compressed. To send a PDF, add it from the website.</Line>
          </View>
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} tone="properties" />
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

type DocumentProps = (typeof DOCUMENT_KINDS)[number] & { proof: Documents; isFirst?: boolean; onAdd: () => void };

/** One kind of document: what it is, the file on record, and Add or Replace. */
function Document({ proof, kind, label, hint, isFirst = false, onAdd }: DocumentProps) {
  const c = useColors();
  const { documents, busy, isPreparing, problems, failed, send } = proof;
  const existing = documents.data?.find((row) => row.kind === kind);
  const retry = failed[kind];

  return (
    <View style={styles.document}>
      <View style={styles.name}>
        <Text style={[isFirst ? textStyles.titleSmall : textStyles.heading, { color: c.ink }]} accessibilityRole="header">
          {label}
        </Text>
        <Text style={[textStyles.bodySmall, { color: c.muted }]}>{hint}</Text>
      </View>
      {existing ? <OnFile name={existing.fileName} date={new Date(existing.uploadedAt).toLocaleDateString('en-IN')} /> : null}
      {busy === kind ? (
        <Text style={[textStyles.caption, { color: c.muted }]} accessibilityLiveRegion="polite">
          {isPreparing ? 'Preparing…' : 'Uploading…'}
        </Text>
      ) : null}
      <FieldError message={problems[kind]} isLive />
      <Button
        label={existing ? `Replace ${label.toLowerCase()}` : `Add ${label.toLowerCase()}`}
        variant={existing ? 'secondary' : 'quiet'}
        icon={existing ? undefined : 'plus'}
        onPress={onAdd}
        isLoading={busy === kind}
        disabled={busy !== null}
        accessibilityHint="Take a photo, or choose one from your phone"
      />
      {retry ? <Button label="Try that file again" variant="secondary" onPress={() => void send(kind, label, retry)} disabled={busy !== null} /> : null}
    </View>
  );
}

function OnFile({ name, date }: { name: string; date: string }) {
  const c = useColors();
  return (
    <View style={[styles.onFile, { backgroundColor: c.propertiesPale }]} accessible accessibilityLabel={`On file: ${name}, uploaded ${date}`}>
      <View style={[styles.sheet, { backgroundColor: c.page }]}>
        <Icon name="document" size={40} color={c.ink} />
        <View style={[styles.tick, { backgroundColor: c.ink }]}>
          <Icon name="check" size={20} color={c.onInk} />
        </View>
      </View>
      <View style={styles.file}>
        <Text style={[textStyles.bodySmall, { color: c.ink }]}>On file</Text>
        <Text style={[textStyles.heading, { color: c.ink }]}>{name}</Text>
        <Text style={[textStyles.bodySmall, { color: c.ink }]}>Uploaded {date}</Text>
      </View>
    </View>
  );
}

function Line({ icon, children }: { icon: IconName; children: string }) {
  const c = useColors();
  return (
    <View style={styles.line}>
      <Icon name={icon} size={22} color={c.ink} />
      <Text style={[textStyles.bodySmall, styles.file, { color: c.ink }]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingBottom: 32 },
  rest: { marginTop: 14, gap: 18 },
  outlined: { padding: 16, borderWidth: 1, borderRadius: radius.card, borderCurve: 'continuous' },
  document: { gap: 14 },
  name: { gap: 4 },
  onFile: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 18, paddingHorizontal: 16, borderRadius: radius.tile, borderCurve: 'continuous' },
  sheet: {
    width: 76,
    height: 98,
    borderRadius: radius.checkbox,
    borderTopRightRadius: radius.bar,
    boxShadow: shadows.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tick: { position: 'absolute', right: -10, bottom: -8, width: 32, height: 32, borderRadius: radius.badge, alignItems: 'center', justifyContent: 'center' },
  file: { flex: 1 },
  line: { flexDirection: 'row', gap: 12, paddingHorizontal: 2 },
});
