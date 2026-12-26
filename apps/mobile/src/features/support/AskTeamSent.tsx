import { router } from 'expo-router';
import type { SupportTicketReceipt } from '@buybuild/contracts/types';
import { Button } from '@/features/ui/Button';
import { useAnnounce } from '@/lib/useAnnounce';
import { sentWords } from './askTeam';
import { SentPage } from './SentPage';

interface AskTeamSentProps {
  receipt: SupportTicketReceipt;
  email: string;
  productName: string;
  pincode: string | null;
}

const TITLE = 'Our team has your question';

/** A question about a product, sent, with the reference the server gave. */
export function AskTeamSent({ receipt, email, productName, pincode }: AskTeamSentProps) {
  const message = `We will reply to ${email}.`;
  useAnnounce(`${TITLE}. ${message} Your reference is ${receipt.ticketCode}.`);

  return (
    <SentPage
      title={TITLE}
      message={message}
      tag="Materials"
      sent={sentWords(receipt.createdAt, new Date())}
      words={productName}
      facts={[
        ...(pincode === null ? [] : [{ label: 'Pincode', value: pincode }]),
        { label: 'Your reference', value: receipt.ticketCode },
      ]}
      answer={{ title: 'You get an email', detail: `To ${email}` }}
      onLeave={() => (router.canGoBack() ? router.back() : router.replace('/materials'))}
    >
      <Button label="Back to materials" onPress={() => router.dismissTo('/materials')} />
      <Button label="See all categories" variant="secondary" onPress={() => router.dismissTo('/categories')} />
    </SentPage>
  );
}
