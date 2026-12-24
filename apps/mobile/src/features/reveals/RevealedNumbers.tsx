import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { Button } from '@/features/ui/Button';
import { DisclosureRow } from '@/features/ui/DisclosureRow';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { Sheet } from '@/features/ui/Sheet';
import { TextLink } from '@/features/ui/TextLink';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { formatPhone } from './contactState';
import type { RevealedRow } from './revealedList';
import { useRevealedList } from './useReveals';

/**
 * The numbers this account has been given, and how many are left.
 *
 * These are the person's own reveals, numbers they already asked for and were
 * given, so showing them again here is not a disclosure, and calling one
 * costs nothing.
 */
export function RevealedNumbers({ userId }: { userId: string }) {
  const c = useColors();
  const reveals = useRevealedList(userId);
  const [open, setOpen] = useState<RevealedRow | null>(null);
  const { page } = reveals;

  return (
    <View>
      <SectionTitle title="Numbers you have revealed" variant="group" />

      {reveals.state === 'loading' ? (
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
          <TextLink label="Try again" onPress={reveals.refetch} />
        </View>
      ) : null}

      {page ? (
        <>
          <Text style={[textStyles.heading, styles.allowance, { color: c.ink }]}>
            {`${page.remaining} of ${page.quota} free reveals left this month`}
          </Text>
          <View style={styles.rows}>
            {page.rows.length === 0 ? (
              <Text style={[textStyles.body, { color: c.muted }]}>
                None yet. Open a property or a business to see its owner’s number.
              </Text>
            ) : (
              page.rows.map((row) => (
                <DisclosureRow
                  key={row.id}
                  title={row.title}
                  subtitle={row.kind}
                  accessibilityHint="Shows the number"
                  onPress={() => setOpen(row)}
                />
              ))
            )}
          </View>
        </>
      ) : null}

      {open ? <RevealedNumber row={open} onClose={() => setOpen(null)} /> : null}
    </View>
  );
}

/** One number again, ready to call. It works for a home that has since been taken down, too. */
function RevealedNumber({ row, onClose }: { row: RevealedRow; onClose: () => void }) {
  const c = useColors();
  const { page, phones: numbers } = row;

  return (
    <Sheet
      isVisible
      title={row.title}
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
                router.push(page.href as Href);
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
        <Text style={[textStyles.body, { color: c.ink }]}>{row.kind}</Text>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: 16, width: '80%', height: 18, borderRadius: radius.pill },
  allowance: { marginTop: 12 },
  rows: { marginTop: 8 },
  numbers: { gap: 4 },
  footer: { gap: 8 },
});
