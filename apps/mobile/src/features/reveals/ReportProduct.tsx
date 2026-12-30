import { useState } from 'react';
import { View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { Sheet } from '@/features/ui/Sheet';
import { useSession } from '@/lib/sessionContext';
import { ReportFields, SendReportButton, useReportForm } from './ReportForm';
import { ReportRow } from './ReportRow';

/** "Report this product" at the foot of its page. Report only: many shops sell it, so there is no one person to block. */
export function ReportProduct({ code }: { code: string }) {
  const { user } = useSession();
  const path = usePathname();
  const [isOpen, setOpen] = useState(false);
  const form = useReportForm({ kind: 'material', code });

  const open = () => (user === null ? router.push(`/auth?next=${encodeURIComponent(path)}`) : setOpen(true));

  return (
    <View>
      <ReportRow question="Something wrong on this page?" label="Report this product" onPress={open} />
      <Sheet
        isVisible={isOpen}
        title="Report this product"
        onClose={() => setOpen(false)}
        footer={
          form.isClosed ? null : <SendReportButton form={form} />
        }
      >
        <ReportFields form={form} onLeave={() => setOpen(false)} />
      </Sheet>
    </View>
  );
}
