import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { Button } from '@/features/ui/Button';
import { Sheet } from '@/features/ui/Sheet';
import { TextLink } from '@/features/ui/TextLink';
import { useSession } from '@/lib/sessionContext';
import { ReportFields, useReportForm } from './ReportForm';

/** "Report this product" at the foot of its page. Report only: many shops sell it, so there is no one person to block. */
export function ReportProduct({ code }: { code: string }) {
  const { user } = useSession();
  const path = usePathname();
  const [isOpen, setOpen] = useState(false);
  const form = useReportForm({ kind: 'material', code });

  const open = () => (user === null ? router.push(`/auth?next=${encodeURIComponent(path)}`) : setOpen(true));

  return (
    <View style={styles.link}>
      <TextLink label="Report this product" variant="low" onPress={open} />
      <Sheet
        isVisible={isOpen}
        title="Report this product"
        onClose={() => setOpen(false)}
        footer={
          form.isClosed ? null : (
            <Button label="Send report" onPress={form.send} disabled={form.reason === null} isLoading={form.isSending} />
          )
        }
      >
        <ReportFields form={form} onLeave={() => setOpen(false)} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  link: { marginTop: 16, alignSelf: 'center' },
});
