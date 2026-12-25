import { useEffect } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AccessibilityInfo, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useProfile } from '@/features/account/useProfile';
import { SessionUnchecked } from '@/features/session/SessionUnchecked';
import { Button } from '@/features/ui/Button';
import { HousePanel } from '@/features/ui/HousePanel';
import { useSession } from '@/lib/sessionContext';
import { pageEdge } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';
import { AskTeamForm } from './AskTeamForm';
import { messageMaxAbout, ticketRequest, withRequestNumber, type TeamQuestion } from './askTeam';
import { openSupportTicket } from './support.client';

/**
 * A new message to our team, from Help and support. Sent with the app's own
 * sign-in, so it and our answer stay on the account. `about` is the request a
 * follow-up is about.
 */
export function NewMessage() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomInset();
  const { about } = useLocalSearchParams<{ about?: string }>();
  const { user, uncheckedReason } = useSession();
  const profile = useProfile(user?.id ?? null);
  const queryClient = useQueryClient();
  const send = useMutation({
    mutationFn: (question: TeamQuestion) =>
      openSupportTicket(ticketRequest(withRequestNumber(question, about), 'General Query')),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['support', 'mine'] }),
  });

  // Signed out, the message would not be on any account: the route guard signs them in first.
  if (!user) {
    return uncheckedReason !== null ? <SessionUnchecked /> : null;
  }
  if (send.data) {
    return (
      <ScrollView
        style={{ backgroundColor: c.page }}
        contentContainerStyle={[
          styles.page,
          { paddingTop: insets.top + 16, paddingBottom: 24 + bottomInset },
        ]}
        contentInsetAdjustmentBehavior="never"
      >
        <Sent reference={send.data.ticketCode} />
      </ScrollView>
    );
  }
  return (
    <AskTeamForm
      header={{
        tone: 'properties',
        title: 'Send a message',
        subtitle: about
          ? `About request ${about}. We add the number for you.`
          : 'Our team reads it and answers you.',
      }}
      sendLabel="Send message"
      // The form keeps what it starts with, so an email that arrives late is typed, never swapped in.
      initial={{
        name: user.fullName ?? '',
        email: profile.data?.email ?? '',
        phone: '',
        message: '',
      }}
      messageMax={messageMaxAbout(about)}
      isSending={send.isPending}
      failure={send.error?.message ?? ''}
      onSend={(question) => send.mutate(question)}
    />
  );
}

function Sent({ reference }: { reference: string }) {
  const message = `Your reference is ${reference}. You can find it under Help and support.`;
  useEffect(
    () => AccessibilityInfo.announceForAccessibility(`Message sent. ${message}`),
    [message],
  );
  return (
    <View>
      <HousePanel tone="properties" icon="mail" title="Message sent" message={message}>
        <Button
          label="Done"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/support'))}
        />
      </HousePanel>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, paddingHorizontal: pageEdge },
});
