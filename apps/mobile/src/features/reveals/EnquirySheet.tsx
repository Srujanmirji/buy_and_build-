import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useMutation } from '@tanstack/react-query';
import { router, useFocusEffect, usePathname } from 'expo-router';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { BlockedNotice } from '@/features/account/BlockedNotice';
import { isCramped } from '@/features/account/layoutRules';
import { useAccountBlock } from '@/features/account/useAccountBlock';
import {
  ENQUIRY_MAX,
  enquiryCount,
  enquiryProblem,
  holdQuestion,
  takeQuestion,
} from '@/features/projects/projectEnquiry';
import { Button } from '@/features/ui/Button';
import { Photo } from '@/features/ui/Photo';
import { Sheet, ShowInSheet } from '@/features/ui/Sheet';
import { TextField } from '@/features/ui/TextField';
import { useSession } from '@/lib/sessionContext';
import { radius, scale, textStyles } from '@/lib/theme';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import { sendEnquiry } from './reveals.client';

/** Long enough for sign-in to finish leaving: iPhone cannot present a sheet over a modal still closing. */
const REOPEN_DELAY_MS = 600;
const THUMB = 88 * scale;

/**
 * A written message to a project's builder or a property's owner. Signed out,
 * the words are held while the buyer signs in, the sheet comes back with them,
 * and only another tap sends.
 */
export function useEnquiry(subjectType: 'project' | 'listing', subjectCode: string) {
  const { user, signOutCount } = useSession();
  const path = usePathname();
  const send = useMutation({ mutationFn: sendEnquiry });
  const [isOpen, setOpen] = useState(false);
  // Stamped with the session's count: words typed before a sign-out are not shown after it.
  const [draft, setDraft] = useState({ text: '', at: signOutCount });
  const [problem, setProblem] = useState<string | null>(null);
  const [isRead, setRead] = useState(false);
  const message = draft.at === signOutCount ? draft.text : '';
  const { reset } = send;
  useEffect(() => reset, [reset, user?.id, subjectCode]);

  useFocusEffect(
    useCallback(() => {
      const timer = setTimeout(() => {
        const held = takeQuestion(subjectCode, signOutCount);
        if (held === null) return;
        setDraft({ text: held, at: signOutCount });
        setOpen(true);
      }, REOPEN_DELAY_MS);
      return () => clearTimeout(timer);
    }, [subjectCode, signOutCount]),
  );

  return {
    isOpen,
    isSignedIn: user !== null,
    message,
    sentMessage: send.variables?.message ?? '',
    problem: problem ?? send.error?.message ?? '',
    isSending: send.isPending,
    isSent: user !== null && send.data !== undefined,
    open: () => {
      // An old refusal, or a question whose "sent" has been read, starts afresh.
      if (send.isError || isRead) {
        if (isRead) setDraft({ text: '', at: signOutCount });
        setRead(false);
        reset();
      }
      setOpen(true);
    },
    close: () => {
      // A failure has nowhere else to be seen, so the sheet stays until the send ends.
      if (send.isPending) return;
      setOpen(false);
      setProblem(null);
      // Not reset here: the sheet would turn back into the form as it slides away.
      if (send.isSuccess) setRead(true);
    },
    write: (text: string) => {
      setDraft({ text, at: signOutCount });
      setProblem(null);
    },
    submit: () => {
      const wrong = enquiryProblem(message);
      if (wrong) return setProblem(wrong);
      if (!user) {
        holdQuestion({ code: subjectCode, message, signOutCount });
        setOpen(false);
        router.push(`/auth?next=${encodeURIComponent(path)}`);
        return;
      }
      send.mutate({ subjectType, subjectCode, message: message.trim() });
    },
  };
}

export type Enquiry = ReturnType<typeof useEnquiry>;

interface EnquirySheetProps {
  enquiry: Enquiry;
  title: string;
  sentTitle: string;
  /** What is being asked about: its photo, and the lines beside it. */
  photo: string | null;
  about: ReactNode;
  fieldLabel: string;
  sendLabel: string;
  /** What sending shares, and with whom. Said above the button. */
  sharing: string;
  /** What the sheet holds once the message has gone. */
  sent: ReactNode;
}

export function EnquirySheet({
  enquiry,
  title,
  sentTitle,
  photo,
  about,
  fieldLabel,
  sendLabel,
  sharing,
  sent,
}: EnquirySheetProps) {
  const c = useColors();
  const { isOpen, isSent, problem, message } = enquiry;
  useAnnounce(isOpen ? problem : '');
  const block = useAccountBlock();
  const { width, fontScale } = useWindowDimensions();
  // Above Send, where it is seen with the keyboard up. Large text would push Send off
  // the sheet from there, so it stays in the page and the sheet scrolls to it.
  const isPinned = !isCramped(width, fontScale);
  const why = problem ? (
    <Text
      style={[textStyles.bodySmall, { color: c.danger }]}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
    >
      {problem}
    </Text>
  ) : null;

  return (
    <Sheet
      isVisible={isOpen}
      title={isSent ? sentTitle : title}
      onClose={enquiry.close}
      footer={
        isSent || block ? undefined : (
          <View style={styles.foot}>
            {isPinned ? why : null}
            <Button
              label={enquiry.isSignedIn ? sendLabel : 'Sign in to send'}
              onPress={enquiry.submit}
              isLoading={enquiry.isSending}
            />
          </View>
        )
      }
    >
      {block ? (
        <BlockedNotice block={block} onLeave={enquiry.close} />
      ) : isSent ? (
        sent
      ) : (
        <View style={styles.form}>
          <View style={[styles.about, { backgroundColor: c.page }]}>
            <View style={[styles.thumb, { backgroundColor: c.page }]}>
              <Photo source={photo} fallbackIcon="floors" iconSize={32} />
            </View>
            <View style={styles.grow}>{about}</View>
          </View>
          <View>
            <TextField
              label={fieldLabel}
              value={message}
              onChangeText={enquiry.write}
              multiline
              multilineHeight={132}
              maxLength={ENQUIRY_MAX}
              hasError={problem !== ''}
            />
            <Text style={[textStyles.note, styles.count, { color: c.muted }]}>
              {enquiryCount(message)}
            </Text>
          </View>
          {why && !isPinned ? <ShowInSheet key={problem}>{why}</ShowInSheet> : null}
          <Text style={[textStyles.note, { color: c.ink }]}>{sharing}</Text>
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  form: { gap: 16 },
  foot: { gap: 8 },
  about: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 12,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  thumb: {
    width: THUMB,
    height: THUMB,
    borderRadius: radius.tile,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  grow: { flex: 1 },
  count: { marginTop: 8 },
});
