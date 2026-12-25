import { useEffect } from 'react';
import { router } from 'expo-router';
import { AccessibilityInfo, Linking, StyleSheet, Text, View, type ColorValue } from 'react-native';
import { formatPhone } from '@/features/reveals/contactState';
import { RevealedCard, RevealMeter } from '@/features/reveals/RevealCards';
import { RevealSteps } from '@/features/reveals/RevealSteps';
import type { Contact } from '@/features/reveals/useContact';
import { Button } from '@/features/ui/Button';
import { Icon, type IconName } from '@/features/ui/Icon';
import { Sheet } from '@/features/ui/Sheet';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/**
 * The builder's number: what a reveal shares and costs, then the number. The
 * number is only ever the answer to the reveal (`useContact`).
 */
export function ProjectRevealSheet({
  contact,
  builderName,
}: {
  contact: Contact;
  builderName: string;
}) {
  const { state, revealed } = contact;
  const quota = state.kind === 'can_reveal' || state.kind === 'quota_reached' ? state.quota : null;
  // The button a screen reader was on goes away with the number's arrival, so say it.
  const shownPhone = revealed?.phone;
  useEffect(() => {
    if (shownPhone)
      AccessibilityInfo.announceForAccessibility(
        `${builderName}, phone number ${formatPhone(shownPhone)}`,
      );
  }, [shownPhone, builderName]);

  const call = (phone: string) => void Linking.openURL(`tel:${phone}`);
  const findInAccount = () => {
    contact.close();
    // As `ContactPanel`: a `push` from a root page would stack a second set of tabs.
    router.dismissTo('/(properties)/(account)/revealed', { withAnchor: true });
  };

  return (
    <Sheet
      isVisible={contact.isOpen && state.kind !== 'signed_out'}
      title={`Contact ${builderName}`}
      onClose={contact.close}
    >
      {revealed ? (
        <View style={styles.block}>
          <RevealedCard
            who="the builder"
            revealed={revealed}
            quota={quota}
            onCall={call}
            onFind={findInAccount}
          />
          <Button label={`Call ${builderName}`} icon="phone" onPress={() => call(revealed.phone)} />
        </View>
      ) : (
        <View style={styles.block}>
          {state.kind === 'can_reveal' ? <Swap /> : null}
          <RevealSteps
            contact={contact}
            who="the builder"
            meter={
              state.kind === 'can_reveal' && !state.isFree ? (
                <RevealMeter remaining={state.remaining} quota={state.quota} />
              ) : null
            }
          />
        </View>
      )}
    </Sheet>
  );
}

/** Who gets what, side by side. */
function Swap() {
  const c = useColors();
  const sides: { icon: IconName; who: string; gets: string; fill: ColorValue }[] = [
    { icon: 'phone', who: 'You see', gets: 'The builder’s number', fill: c.properties },
    { icon: 'user', who: 'They see', gets: 'Your name and number', fill: c.propertiesPale },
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
  block: { gap: 12 },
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
