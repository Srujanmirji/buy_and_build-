import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import type { ContactRevealEntry } from '@buybuild/contracts/types';
import { Button } from '@/features/ui/Button';
import { DisclosureRow } from '@/features/ui/DisclosureRow';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { Sheet } from '@/features/ui/Sheet';
import { TextLink } from '@/features/ui/TextLink';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { formatPhone } from './contactState';
import { useContactReveals } from './useReveals';

const KIND = { listing: 'Property', provider: 'Business', project: 'Project' } as const;

/**
 * The numbers this account has been given, and how many are left.
 *
 * These are the person's own reveals, numbers they already asked for and were
 * given, so showing them again here is not a disclosure, and calling one
 * costs nothing.
 */
export function RevealedNumbers({ userId }: { userId: string }) {
  const c = useColors();
  const reveals = useContactReveals(userId);
  const [open, setOpen] = useState<ContactRevealEntry | null>(null);

  return (
    <View>
      <SectionTitle title="Numbers you have revealed" variant="group" />

      {reveals.isPending ? (
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Loading your reveals"
          style={[styles.loading, { backgroundColor: c.surface }]}
        />
      ) : null}
      {reveals.error ? (
        <View style={styles.allowance}>
          <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert">
            Could not load your reveals.
          </Text>
          <TextLink label="Try again" onPress={() => void reveals.refetch()} />
        </View>
      ) : null}

      {reveals.data ? (
        <>
          <Text style={[textStyles.heading, styles.allowance, { color: c.ink }]}>
            {`${reveals.data.revealsRemaining} of ${reveals.data.monthlyQuota} free reveals left this month`}
          </Text>
          <View style={styles.rows}>
            {reveals.data.items.length === 0 ? (
              <Text style={[textStyles.body, { color: c.muted }]}>
                None yet. Open a property or a business to see its owner’s number.
              </Text>
            ) : (
              reveals.data.items.map((item) => (
                <DisclosureRow
                  key={item.id}
                  title={item.subjectName}
                  subtitle={KIND[item.subjectType]}
                  accessibilityHint="Shows the number"
                  onPress={() => setOpen(item)}
                />
              ))
            )}
          </View>
        </>
      ) : null}

      {open ? <RevealedNumber entry={open} onClose={() => setOpen(null)} /> : null}
    </View>
  );
}

/** One number again, ready to call. It works for a home that has since been taken down, too. */
function RevealedNumber({ entry, onClose }: { entry: ContactRevealEntry; onClose: () => void }) {
  const c = useColors();
  const page = pageOf(entry);
  const numbers = entry.secondaryPhone ? [entry.phone, entry.secondaryPhone] : [entry.phone];

  return (
    <Sheet
      isVisible
      title={entry.subjectName}
      onClose={onClose}
      footer={
        <View style={styles.footer}>
          {numbers.map((phone, index) => (
            <Button
              key={phone}
              label={numbers.length > 1 ? `Call ${formatPhone(phone)}` : 'Call'}
              icon="phone"
              variant={index === 0 ? 'primary' : 'secondary'}
              onPress={() => void Linking.openURL(`tel:${phone}`)}
            />
          ))}
          {page ? (
            <Button
              label={page.label}
              variant="secondary"
              onPress={() => {
                onClose();
                router.push(page.href);
              }}
            />
          ) : null}
        </View>
      }
    >
      <View style={styles.numbers}>
        {numbers.map((phone) => (
          <Text key={phone} style={[textStyles.title, { color: c.ink }]} selectable>
            {formatPhone(phone)}
          </Text>
        ))}
        <Text style={[textStyles.body, { color: c.inkSoft }]}>{KIND[entry.subjectType]}</Text>
      </View>
    </Sheet>
  );
}

/** Its page in the app. Projects have none. */
function pageOf({ subjectType, subjectCode }: ContactRevealEntry): { label: string; href: Href } | null {
  if (subjectType === 'listing') return { label: 'Open the property', href: `/properties/${subjectCode}` as Href };
  if (subjectType === 'provider') return { label: 'Open the business', href: `/services/${subjectCode}` as Href };
  return null;
}

const styles = StyleSheet.create({
  loading: { marginTop: 16, width: '80%', height: 18, borderRadius: radius.pill },
  allowance: { marginTop: 12 },
  rows: { marginTop: 8 },
  numbers: { gap: 4 },
  footer: { gap: 8 },
});
