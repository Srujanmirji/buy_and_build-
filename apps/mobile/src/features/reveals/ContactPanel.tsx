import { Linking, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { DisclosureRow } from '@/features/ui/DisclosureRow';
import { Sheet } from '@/features/ui/Sheet';
import { useColors } from '@/lib/useColors';
import { textStyles } from '@/lib/theme';
import { formatPhone, inlineNote, revealedNote, type SubjectType } from './contactState';
import { RevealSteps } from './RevealSteps';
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
}

/**
 * A number behind a button, for a page that keeps its own hero: a business.
 * The sheet says what it costs, then shows the number. A property shows the
 * number in its hero instead (`ListingDetail`); both ask through `useContact`.
 */
export function ContactPanel({ subjectType, subjectCode, who, name, isQuiet = false }: ContactPanelProps) {
  const c = useColors();
  const contact = useContact(subjectType, subjectCode);
  const { state, revealed } = contact;
  const second = revealed?.secondaryPhone;

  return (
    <View style={!isQuiet && styles.inline}>
      {isQuiet ? (
        <DisclosureRow
          title="Show number"
          subtitle={state.kind === 'loading' ? 'Checking your free reveals…' : inlineNote(state, who, Boolean(revealed))}
          onPress={() => (state.kind === 'loading' ? undefined : contact.open())}
        />
      ) : (
        <>
          <Button label={revealed ? 'Show number' : 'Reveal number'} onPress={contact.open} isLoading={state.kind === 'loading'} />
          <Text style={[textStyles.caption, styles.note, { color: c.muted }]}>{inlineNote(state, who, Boolean(revealed))}</Text>
        </>
      )}

      <Sheet isVisible={contact.isOpen} title={revealed ? revealed.name : `Contact ${name ?? who}`} onClose={contact.close}>
        {revealed ? (
          <View style={styles.block} accessibilityLiveRegion="polite">
            <Text style={[textStyles.title, { color: c.ink }]} selectable accessibilityLabel={`Phone number ${formatPhone(revealed.phone)}`}>
              {formatPhone(revealed.phone)}
            </Text>
            <Button label={`Call ${revealed.name}`} onPress={() => void Linking.openURL(`tel:${revealed.phone}`)} />
            {/* A second number comes only with the first. */}
            {second ? (
              <Button label={`Also ${formatPhone(second)}`} variant="secondary" onPress={() => void Linking.openURL(`tel:${second}`)} />
            ) : null}
            <Text style={[textStyles.caption, styles.note, { color: c.muted }]}>{revealedNote(revealed, who)}</Text>
          </View>
        ) : (
          <RevealSteps contact={contact} who={who} />
        )}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  inline: { gap: 12 },
  block: { gap: 12 },
  note: { textAlign: 'center' },
});
