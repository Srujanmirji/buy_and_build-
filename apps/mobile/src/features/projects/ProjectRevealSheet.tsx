import { useEffect } from 'react';
import { router } from 'expo-router';
import { AccessibilityInfo, Linking, StyleSheet, Text, View, type ColorValue } from 'react-native';
import { formatPhone } from '@/features/reveals/contactState';
import { RevealedCard } from '@/features/reveals/RevealCards';
import { RevealSteps, SignInButtons } from '@/features/reveals/RevealSteps';
import type { Contact } from '@/features/reveals/useContact';
import { Button } from '@/features/ui/Button';
import { Icon, type IconName } from '@/features/ui/Icon';
import { Sheet } from '@/features/ui/Sheet';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/**
 * The builder's or an expert's number: what a reveal shares and costs, then the
 * number. The number is only ever the answer to the reveal (`useContact`).
 */
export function ProjectRevealSheet({
  contact,
  name,
  kind = 'builder',
}: {
  contact: Contact;
  /** Whose number: the builder's name, or the expert's business name. */
  name: string;
  kind?: 'builder' | 'expert';
}) {
  const { state, revealed } = contact;
  const who = `the ${kind}`;
  const tone = kind === 'expert' ? 'services' : 'properties';
  const quota = state.kind === 'can_reveal' || state.kind === 'quota_reached' ? state.quota : null;
  // The button a screen reader was on goes away with the number's arrival, so say it.
  const shownPhone = revealed?.phone;
  useEffect(() => {
    if (shownPhone)
      AccessibilityInfo.announceForAccessibility(
        `${name}, phone number ${formatPhone(shownPhone)}`,
      );
  }, [shownPhone, name]);

  const call = (phone: string) => void Linking.openURL(`tel:${phone}`);
  const findInAccount = () => {
    contact.close();
    // As `ContactPanel`: a `push` from a root page would stack a second set of tabs.
    router.dismissTo(
      kind === 'expert' ? '/(services)/(account)/revealed' : '/(properties)/(account)/revealed',
      { withAnchor: true },
    );
  };

  return (
    <Sheet
      isVisible={contact.isOpen}
      title={`Contact ${name}`}
      onClose={contact.close}
      footer={
        revealed ? (
          <Button label={`Call ${name}`} icon="phone" onPress={() => call(revealed.phone)} />
        ) : state.kind === 'signed_out' ? (
          <SignInButtons contact={contact} />
        ) : undefined
      }
    >
      {revealed ? (
        <RevealedCard
          who={who}
          tone={tone}
          revealed={revealed}
          quota={quota}
          onCall={call}
          onFind={findInAccount}
        />
      ) : (
        <RevealSteps
          contact={contact}
          who={who}
          tone={tone}
          card={state.kind === 'can_reveal' ? <Swap kind={kind} /> : null}
        />
      )}
    </Sheet>
  );
}

/** Who gets what, side by side. */
function Swap({ kind }: { kind: 'builder' | 'expert' }) {
  const c = useColors();
  const { tintStrong: fill, tint: pale } = useColors(
    kind === 'expert' ? 'services' : 'properties',
  );
  const sides: { icon: IconName; who: string; gets: string; fill: ColorValue }[] = [
    { icon: 'phone', who: 'You see', gets: `The ${kind}’s number`, fill },
    { icon: 'user', who: 'They see', gets: 'Your name and number', fill: pale },
  ];
  return (
    <View style={styles.sides}>
      {sides.map(({ icon, who, gets, fill }) => (
        <View
          key={who}
          style={[styles.side, { backgroundColor: fill }]}
          accessible
          accessibilityLabel={`${who}: ${gets}`}
        >
          <Icon name={icon} size={28} color={c.ink} />
          <View>
            <Text style={[textStyles.note, { color: c.ink }]}>{who}</Text>
            <Text style={[textStyles.rowTitle, { color: c.ink }]}>{gets}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  sides: { flexDirection: 'row', gap: 10 },
  side: {
    flex: 1,
    minHeight: 120,
    padding: 14,
    gap: 16,
    justifyContent: 'space-between',
    borderRadius: radius.tile,
    borderCurve: 'continuous',
  },
});
