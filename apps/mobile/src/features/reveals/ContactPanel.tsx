import { useEffect, type ReactNode } from 'react';
import { AccessibilityInfo, Linking, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button } from '@/features/ui/Button';
import { DisclosureRow } from '@/features/ui/DisclosureRow';
import { Sheet } from '@/features/ui/Sheet';
import { useColors } from '@/lib/useColors';
import { textStyles } from '@/lib/theme';
import { formatPhone, inlineNote, type SubjectType } from './contactState';
import { RevealedCard } from './RevealCards';
import { RevealSteps, SignInButtons } from './RevealSteps';
import { useContact } from './useContact';

interface ContactPanelProps {
  subjectType: SubjectType;
  subjectCode: string;
  /** Who the number belongs to, before we know their name: "this business". */
  who: string;
  /** Their public name, when there is one: the sheet says "Contact Ravi K.". */
  name?: string | null;
  /** A row instead of the main button, on a page whose main button is something else. */
  isQuiet?: boolean;
  /** Under the number: "Contractor, Vidyanagar". */
  line?: string;
  /** At the head of the sheet, before the number is asked for. */
  card?: ReactNode;
}

/**
 * A number behind a button, for a page that keeps its own hero: a business.
 * The sheet says what it costs, then shows the number. A property shows the
 * number on its page instead (`ListingDetail`); both ask through `useContact`.
 */
export function ContactPanel({
  subjectType,
  subjectCode,
  who,
  name,
  isQuiet = false,
  line,
  card,
}: ContactPanelProps) {
  const c = useColors();
  const contact = useContact(subjectType, subjectCode);
  const { state, revealed } = contact;
  const tone = subjectType === 'provider' ? 'services' : 'properties';
  const quota = state.kind === 'can_reveal' || state.kind === 'quota_reached' ? state.quota : null;
  const call = (phone: string) => void Linking.openURL(`tel:${phone}`);
  const findInAccount = () => {
    contact.close();
    // Account in this page's own section: a bare `/revealed` opens Materials' copy, and `push` would stack a second set of tabs.
    router.dismissTo(
      subjectType === 'provider'
        ? '/(services)/(account)/revealed'
        : '/(properties)/(account)/revealed',
      { withAnchor: true },
    );
  };
  // The button a screen reader was on goes away with the number's arrival, so say it.
  const shownPhone = revealed?.phone;
  const shownName = revealed?.name;
  useEffect(() => {
    if (shownPhone)
      AccessibilityInfo.announceForAccessibility(
        `${shownName}, phone number ${formatPhone(shownPhone)}`,
      );
  }, [shownPhone, shownName]);

  return (
    <View style={!isQuiet && styles.inline}>
      {isQuiet ? (
        <DisclosureRow
          title="Show number"
          subtitle={
            state.kind === 'loading'
              ? 'Checking your free reveals…'
              : inlineNote(state, who, Boolean(revealed))
          }
          onPress={() => (state.kind === 'loading' ? undefined : contact.open())}
        />
      ) : (
        <>
          <Button
            label={
              revealed || (state.kind === 'can_reveal' && state.isFree)
                ? 'Show number'
                : 'Reveal number'
            }
            onPress={contact.open}
            isLoading={state.kind === 'loading'}
          />
          <Text style={[textStyles.caption, styles.note, { color: c.muted }]}>
            {inlineNote(state, who, Boolean(revealed))}
          </Text>
        </>
      )}

      <Sheet
        isVisible={contact.isOpen}
        title={revealed ? revealed.name : `Contact ${name ?? who}`}
        onClose={contact.close}
        footer={
          revealed ? (
            <Button
              label={`Call ${revealed.name}`}
              icon="phone"
              onPress={() => call(revealed.phone)}
            />
          ) : state.kind === 'signed_out' ? (
            <SignInButtons contact={contact} />
          ) : undefined
        }
      >
        {revealed ? (
          <RevealedCard
            who={who}
            line={line}
            revealed={revealed}
            quota={quota}
            tone={tone}
            onCall={call}
            onFind={findInAccount}
          />
        ) : (
          <RevealSteps contact={contact} who={who} tone={tone} card={card} isSignInPinned />
        )}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  inline: { gap: 12 },
  note: { textAlign: 'center' },
});
