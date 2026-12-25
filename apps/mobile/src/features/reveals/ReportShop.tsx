import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { shopCount } from '@/features/marketplace/productWords';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { Sheet } from '@/features/ui/Sheet';
import { TextLink } from '@/features/ui/TextLink';
import { useSession } from '@/lib/sessionContext';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { ReportFields, useReportForm } from './ReportForm';

interface Props {
  id: string;
  name: string;
  total: number;
  pincode: string;
}

/** "Report this shop" at the foot of a shop's page (board ReportShop). Signed-in people only; the server refuses your own. */
export function ReportShop({ id, name, total, pincode }: Props) {
  const c = useColors();
  const { user } = useSession();
  const path = usePathname();
  const [isOpen, setOpen] = useState(false);
  const form = useReportForm({ kind: 'seller', code: id });

  const open = () =>
    user === null ? router.push(`/auth?next=${encodeURIComponent(path)}`) : setOpen(true);

  return (
    <View style={styles.link}>
      <TextLink label="Report this shop" variant="low" onPress={open} />
      <Sheet
        isVisible={isOpen}
        title="Report this shop"
        onClose={() => setOpen(false)}
        footer={
          form.isClosed ? null : (
            <Button
              label="Send report"
              onPress={form.send}
              disabled={form.reason === null}
              isLoading={form.isSending}
            />
          )
        }
      >
        <View style={[styles.shop, { backgroundColor: c.materialsPale }]} accessible>
          <View style={[styles.art, { backgroundColor: c.materials }]}>
            <Icon name="shop" size={40} color={c.ink} />
          </View>
          <View style={styles.words}>
            <Text style={[textStyles.label, { color: c.ink }]}>{name}</Text>
            <Text style={[textStyles.note, { color: c.ink }]}>{shopCount(total, pincode)}</Text>
          </View>
        </View>
        <ReportFields form={form} onLeave={() => setOpen(false)} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  link: { marginTop: 16, alignSelf: 'center' },
  shop: {
    marginBottom: 20,
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 14,
    paddingRight: 14,
    overflow: 'hidden',
    borderRadius: radius.tile,
    borderCurve: 'continuous',
  },
  art: { width: 84, minHeight: 80, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, justifyContent: 'center', paddingVertical: 8 },
});
