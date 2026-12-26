import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { shopCount } from '@/features/marketplace/productWords';
import { Button } from '@/features/ui/Button';
import { Sheet } from '@/features/ui/Sheet';
import { TextLink } from '@/features/ui/TextLink';
import { useSession } from '@/lib/sessionContext';
import { radius } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { InfoRow } from './CardParts';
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
        <View style={[styles.shop, { backgroundColor: c.page }]} accessible>
          <InfoRow icon="shop" isTinted title={name} note={shopCount(total, pincode)} />
        </View>
        <ReportFields form={form} onLeave={() => setOpen(false)} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  link: { marginTop: 16, alignSelf: 'center' },
  shop: { paddingHorizontal: 14, borderRadius: radius.card, borderCurve: 'continuous' },
});
