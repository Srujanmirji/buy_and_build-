import { useState } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import type { ProviderCheckKind, ProviderVerificationCheck } from '@buybuild/contracts/types';
import { documentName, type PickedDocument } from '@/features/estate/post/documents';
import { Badge } from '@/features/ui/Badge';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { PhotoSourceSheet } from '@/features/ui/PhotoSourceSheet';
import { TextField } from '@/features/ui/TextField';
import { TextLink } from '@/features/ui/TextLink';
import { UploadProgress } from '@/features/ui/UploadProgress';
import { radius, textStyles } from '@/lib/theme';
import { photoFailedWords, type PhotoFrom } from '@/lib/photoFrom';
import { uploadMessageColor } from '@/lib/upload';
import { useColors } from '@/lib/useColors';
import { useUpload } from '@/lib/useUpload';
import { CHECK_STATUS, CHECK_TEXT, readReference, referenceShown } from './checkRules';
import { photoProblem } from './jobForm';
import { sendCheck } from './owner.client';
import { pickPhoto } from './pickPhoto';

const TONE = {
  none: 'neutral',
  pending: 'neutral',
  approved: 'good',
  rejected: 'danger',
} as const;

interface CheckCardProps {
  providerId: string;
  kind: ProviderCheckKind;
  check: ProviderVerificationCheck | undefined;
  /** Its form is showing. One card at a time, so there is one main button. */
  isOpen: boolean;
  /** Opened by the person, over a check that owes nothing: it can be closed again. */
  canCancel: boolean;
  /** Its file went in during this visit. */
  isJustSent: boolean;
  /** A file is going up: no other form may open over it. */
  isBusy: boolean;
  onSending: (isSending: boolean) => void;
  onOpen: () => void;
  onCancel: () => void;
  onSent: (saved: ProviderVerificationCheck) => void;
  onFocus: () => void;
}

/** One piece of evidence: where it stands, and sending a new one. */
export function CheckCard(props: CheckCardProps) {
  const { kind, check, isOpen, isJustSent, isBusy, onOpen } = props;
  const c = useColors();
  const { name } = CHECK_TEXT[kind];
  const status = check?.status ?? 'none';

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text
          style={[textStyles.heading, styles.name, { color: c.ink }]}
          accessibilityRole="header"
        >
          {name}
        </Text>
        <Badge label={CHECK_STATUS[status]} tone={TONE[status]} />
      </View>
      {check?.status === 'rejected' && check.reviewerNote ? (
        <Text style={[textStyles.body, { color: c.ink }]} selectable>
          <Text style={textStyles.label}>Our team: </Text>
          {check.reviewerNote}
        </Text>
      ) : null}
      {isOpen ? (
        <CheckForm {...props} />
      ) : (
        <>
          {check ? (
            <View>
              <Text style={[textStyles.bodySmall, { color: c.ink }]}>{referenceShown(check)}</Text>
              <Text style={[textStyles.note, { color: c.muted }]}>{check.fileName}</Text>
            </View>
          ) : null}
          {isJustSent ? (
            <Text style={[textStyles.noteStrong, { color: c.ink }]} accessibilityRole="alert">
              Sent. Our team will check it.
            </Text>
          ) : null}
          <Button
            label={check ? 'Send a new file' : 'Add'}
            accessibilityLabel={check ? `Send a new file for ${name}` : `Add ${name}`}
            variant="soft"
            size="small"
            isStretched
            disabled={isBusy}
            onPress={onOpen}
          />
        </>
      )}
    </View>
  );
}

/** Mounted only while open, so what was typed goes when it closes. Never kept anywhere else. */
function CheckForm({
  providerId,
  kind,
  check,
  canCancel,
  onCancel,
  onSent,
  onSending,
  onFocus,
}: CheckCardProps) {
  const c = useColors();
  const text = CHECK_TEXT[kind];
  // A PAN comes back masked, so it is typed afresh; the others as sent.
  const [reference, setReference] = useState(kind === 'identity' ? '' : (check?.reference ?? ''));
  const [file, setFile] = useState<PickedDocument | null>(null);
  const [error, setError] = useState('');
  const [isChoosing, setChoosing] = useState(false);
  const [isSending, setSending] = useState(false);
  const upload = useUpload();
  const fail = (message: string) => {
    setError(message);
    AccessibilityInfo.announceForAccessibility(message);
  };

  const choose = async (from: PhotoFrom) => {
    setError('');
    try {
      const picked = await pickPhoto(from);
      if (!picked) return;
      const problem = photoProblem(picked);
      if (problem) return fail(problem);
      setFile({ ...picked, name: documentName(picked, text.name) });
      AccessibilityInfo.announceForAccessibility('Photo chosen.');
    } catch (cause) {
      fail(photoFailedWords(from, cause));
    }
  };

  const submit = async () => {
    const read = readReference(kind, reference);
    if (!read.ok) return fail(read.error);
    if (!file) return fail('Choose a photo to send.');
    setSending(true);
    onSending(true);
    setError('');
    try {
      const saved = await sendCheck(providerId, kind, file, read.value, upload.start());
      setReference('');
      AccessibilityInfo.announceForAccessibility('Sent. Our team will check it.');
      onSent(saved);
    } catch (cause) {
      fail(cause instanceof Error ? cause.message : 'Could not send that file.');
    } finally {
      setSending(false);
      onSending(false);
    }
  };

  return (
    <View style={styles.form}>
      {check && check.status !== 'rejected' ? (
        <Text style={[textStyles.note, { color: c.ink }]}>
          Sending a new file puts this check back with our team.
        </Text>
      ) : null}
      <TextField
        label={text.reference}
        onFocus={onFocus}
        value={reference}
        onChangeText={(typed) => {
          setReference(typed);
          setError('');
        }}
        maxLength={40}
        editable={!isSending}
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect={false}
        spellCheck={false}
        textContentType="none"
        importantForAutofill="no"
        hint={
          kind === 'identity' && check
            ? 'We don’t show your PAN again once it is sent, so type it in full.'
            : undefined
        }
      />
      {file ? (
        <>
          <View style={[styles.file, { backgroundColor: c.tint }]}>
            <View style={[styles.paper, { backgroundColor: c.page }]}>
              <Icon name="document" size={26} color={c.ink} />
            </View>
            <View style={styles.name}>
              <Text style={[textStyles.rowTitle, { color: c.ink }]}>{file.name}</Text>
              <Text style={[textStyles.note, { color: c.ink }]}>Ready to send</Text>
            </View>
          </View>
          <View style={styles.link}>
            <TextLink
              label="Choose another photo"
              isDisabled={isSending}
              onPress={() => setChoosing(true)}
            />
          </View>
        </>
      ) : (
        <Button
          label="Choose photo"
          accessibilityLabel={`Choose a photo of your ${text.name}`}
          variant="secondary"
          icon="image"
          disabled={isSending}
          onPress={() => setChoosing(true)}
        />
      )}
      {error ? (
        <Text
          style={[textStyles.note, { color: c[uploadMessageColor(error)] }]}
          accessibilityRole="alert"
        >
          {error}
        </Text>
      ) : null}
      <PhotoSourceSheet
        isVisible={isChoosing}
        title="Add a photo"
        note="A photo or scan: JPEG, PNG or WebP, up to 8 MB."
        onPick={choose}
        onClose={() => setChoosing(false)}
      />
      {isSending && upload.percent !== null ? (
        <UploadProgress percent={upload.percent} onCancel={upload.cancel} />
      ) : null}
      <Button label={text.send} isLoading={isSending} onPress={() => void submit()} />
      {canCancel ? (
        <Button label="Cancel" variant="quiet" disabled={isSending} onPress={onCancel} />
      ) : null}
      <Text style={[textStyles.note, styles.centre, { color: c.muted }]}>
        A photo or scan: JPEG, PNG or WebP, up to 8 MB. To send a PDF, use the website.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  name: { flex: 1 },
  form: { gap: 14 },
  file: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 12,
    borderRadius: radius.tile,
    borderCurve: 'continuous',
  },
  paper: {
    width: 52,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.checkbox,
    borderCurve: 'continuous',
  },
  link: { alignItems: 'flex-start' },
  centre: { textAlign: 'center' },
});
