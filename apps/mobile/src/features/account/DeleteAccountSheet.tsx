import { router, useSegments } from 'expo-router';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { ownListPath } from '@/features/navigation/sections';
import { formatPhone } from '@/features/reveals/contactState';
import { Button } from '@/features/ui/Button';
import { Icon, type IconName } from '@/features/ui/Icon';
import { Sheet } from '@/features/ui/Sheet';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
import { DELETION_FINAL, DELETION_GROUPS } from './accountDeletionCopy';
import { useAccountDeletion } from './useAccountDeletion';

/** The picture beside Erased, Taken down and Kept, in that order. */
const GROUP_ICONS: readonly IconName[] = ['close', 'home', 'document'];
/** Past this, six spaced digits no longer fit the box. */
const CODE_MAX_SCALE = 1.2;
/** The code's digits stand this far apart, in ems. */
const CODE_SPACING = 0.3;

interface DeleteAccountSheetProps {
  isVisible: boolean;
  /** The account's own number, E.164. The code only ever goes here. */
  phone: string;
  onClose: () => void;
  /** Called once the server has deleted the account. */
  onDeleted: () => void;
}

/**
 * Account › Delete account. App Review 5.1.1(v) and Google Play
 * both require it in the app.
 *
 * Explain, then confirm with a code texted to the account's own number. What
 * blocks deletion (an order on its way, money still owed) is asked first, so
 * nobody is sent a code for a deletion the server would refuse.
 *
 * Mounted only while open, so every opening starts from the explanation.
 */
export function DeleteAccountSheet({ isVisible, phone, onClose, onDeleted }: DeleteAccountSheetProps) {
  const c = useColors();
  const flow = useAccountDeletion(phone, onDeleted);
  const segments = useSegments();
  const { stage, error, isBusy } = flow;
  useAnnounce(stage === 'check_failed' ? (flow.checkError ?? '') : error);

  // By the buttons, not under the long explanation, where it could be off the screen.
  const problem =
    error !== '' ? (
      <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
        {error}
      </Text>
    ) : null;

  const keep = <Button label="Keep my account" variant="quiet" disabled={isBusy} onPress={onClose} />;
  const footers = {
    explain: (
      <>
        <Button
          label={`Text a code to ${formatPhone(phone)}`}
          variant="destructive"
          isLoading={flow.isSending}
          onPress={flow.sendCode}
        />
        {keep}
        {__DEV__ ? (
          <Button
            label="Delete without a code (development)"
            variant="secondary"
            isLoading={flow.isDeleting}
            onPress={flow.deleteInDevelopment}
          />
        ) : null}
      </>
    ),
    code: (
      <>
        <Button
          label="Delete my account"
          variant="destructive"
          disabled={!flow.canConfirm}
          isLoading={flow.isDeleting}
          onPress={flow.confirm}
        />
        <Button
          label={flow.resendIn > 0 ? `Send a new code in ${flow.resendIn} s` : 'Send a new code'}
          variant="quiet"
          disabled={isBusy || flow.resendIn > 0}
          onPress={flow.sendCode}
        />
      </>
    ),
    blocked: (
      <>
        <Button
          label="Help and support"
          variant="secondary"
          onPress={() => {
            onClose();
            router.push(ownListPath(segments, '/support'));
          }}
        />
        {keep}
      </>
    ),
    checking: null,
    check_failed: null,
  };
  const buttons = footers[stage];

  return (
    <Sheet
      isVisible={isVisible}
      title="Delete account"
      onClose={isBusy ? () => {} : onClose}
      footer={
        buttons ? (
          <View style={styles.footer}>
            {problem}
            {buttons}
          </View>
        ) : undefined
      }
    >
      {stage === 'checking' ? (
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Checking your account"
          style={[styles.loading, { backgroundColor: c.raised }]}
        />
      ) : null}

      {stage === 'check_failed' ? (
        <View style={styles.block}>
          <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
            {flow.checkError}
          </Text>
          <Button label="Try again" variant="secondary" onPress={flow.retryCheck} />
        </View>
      ) : null}

      {stage === 'blocked' ? (
        <View style={styles.block}>
          <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
            You cannot delete your account yet
          </Text>
          <View style={[styles.reasons, { backgroundColor: c.properties }]}>
            {flow.blockers.map((blocker) => (
              <Text key={blocker.kind} style={[textStyles.body, { color: c.ink }]}>
                {blocker.message}
              </Text>
            ))}
          </View>
        </View>
      ) : null}

      {stage === 'explain' ? <Explanation /> : null}

      {stage === 'code' ? <CodeStep phone={phone} code={flow.code} onChange={flow.setCode} /> : null}
    </Sheet>
  );
}

function Explanation() {
  const c = useColors();
  return (
    <View>
      <Text style={[textStyles.heading, { color: c.danger }]} accessibilityRole="header">
        This cannot be undone
      </Text>
      {DELETION_GROUPS.map((group, index) => (
        <View key={group.heading} style={[styles.group, index > 0 && [styles.line, { borderTopColor: c.line }]]}>
          <View style={[styles.plate, { backgroundColor: c.propertiesPale }]}>
            <Icon name={GROUP_ICONS[index] ?? 'document'} size={22} color={c.ink} />
          </View>
          <View style={styles.words}>
            <Text style={[textStyles.rowTitle, { color: c.ink }]} accessibilityRole="header">
              {group.heading}
            </Text>
            <Text style={[textStyles.note, { color: c.muted }]}>{group.text}</Text>
          </View>
        </View>
      ))}
      <Text style={[textStyles.note, styles.final, { color: c.ink, backgroundColor: c.propertiesPale }]}>{DELETION_FINAL}</Text>
    </View>
  );
}

/** The code, in large spaced digits. The phone's keyboard and SMS autofill fill it. */
function CodeStep({ phone, code, onChange }: { phone: string; code: string; onChange: (text: string) => void }) {
  const c = useColors();
  return (
    <View>
      <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header" accessibilityLiveRegion="polite">
        {`We sent a code to ${formatPhone(phone)}`}
      </Text>
      <Text style={[textStyles.body, styles.explain, { color: c.muted }]}>
        {'Enter it to delete your account.\nThis cannot be undone.'}
      </Text>
      <Text style={[textStyles.labelSmall, styles.label, { color: c.ink }]}>Code</Text>
      <TextInput
        value={code}
        onChangeText={onChange}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        autoFocus
        maxFontSizeMultiplier={CODE_MAX_SCALE}
        cursorColor={c.ink}
        accessibilityLabel="Code"
        style={[
          textStyles.pageTitle,
          styles.code,
          {
            letterSpacing: textStyles.pageTitle.fontSize * CODE_SPACING,
            color: c.ink,
            backgroundColor: c.surface,
            borderColor: c.controlLine,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 14 },
  loading: { width: '60%', height: 18, borderRadius: radius.pill },
  reasons: { gap: 8, paddingHorizontal: 18, paddingVertical: 16, borderRadius: radius.card, borderCurve: 'continuous' },
  group: { flexDirection: 'row', gap: 14, paddingVertical: 14 },
  line: { borderTopWidth: 1 },
  plate: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.control, borderCurve: 'continuous' },
  words: { flex: 1, gap: 2 },
  final: { paddingHorizontal: 14, paddingVertical: 12, borderRadius: radius.control, borderCurve: 'continuous', overflow: 'hidden' },
  explain: { marginTop: 4 },
  label: { marginTop: 20, marginBottom: 8 },
  code: {
    minHeight: 76,
    paddingHorizontal: 16,
    paddingVertical: 0,
    marginBottom: 0,
    lineHeight: undefined,
    // A paragraph of its own on iPhone: see NumberField.
    textAlign: 'left',
    borderWidth: 1.5,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  footer: { gap: 10 },
});
