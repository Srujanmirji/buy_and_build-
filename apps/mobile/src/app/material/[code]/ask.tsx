import { Stack, useLocalSearchParams } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { useMutation } from '@tanstack/react-query';
import type { Sku } from '@buybuild/contracts/types';
import { groupByProduct } from '@/features/catalogue/grouping';
import { useProduct } from '@/features/catalogue/useCatalogue';
import { useLocation } from '@/features/location/locationStore';
import { LoadProblem } from '@/features/marketplace/LoadProblem';
import { ProductGone } from '@/features/marketplace/ProductGone';
import { AskTeamForm } from '@/features/support/AskTeamForm';
import { AskTeamSent } from '@/features/support/AskTeamSent';
import { defaultQuestion, ticketRequest, type TeamQuestion } from '@/features/support/askTeam';
import { openSupportTicket } from '@/features/support/support.client';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { useSession } from '@/lib/sessionContext';
import { pageEdge } from '@/lib/theme';

/**
 * Ask our team about a product nobody near the buyer sells. No account is
 * needed, so nobody is sent to sign in first.
 */
export default function AskAboutProduct() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { data, error, isPending, refetch } = useProduct(code);
  const product = data ? groupByProduct(data)[0]?.product : undefined;

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      {product ? (
        <Ask product={product} />
      ) : (
        // Its header and ProductGone expect a scroll view: iPhone insets that below the status bar.
        <ScrollView contentInsetAdjustmentBehavior="automatic">
          {isPending || error ? (
            <>
              <ScreenHeader leading="back" />
              {isPending ? (
                <View style={{ padding: pageEdge }}>
                  <LoadingSkeleton label="Loading product" variant="row" count={2} />
                </View>
              ) : (
                <LoadProblem
                  error={error}
                  title="Couldn’t load this product"
                  onRetry={() => void refetch()}
                />
              )}
            </>
          ) : (
            <ProductGone />
          )}
        </ScrollView>
      )}
    </>
  );
}

function Ask({ product }: { product: Sku }) {
  const { pincode } = useLocation();
  const { user } = useSession();
  const send = useMutation({
    mutationFn: (question: TeamQuestion) => openSupportTicket(ticketRequest(question)),
  });

  if (send.data) {
    return (
      <AskTeamSent
        receipt={send.data}
        email={send.variables.email.trim()}
        productName={product.name}
        pincode={pincode}
      />
    );
  }
  return (
    <AskTeamForm
      product={product}
      pincode={pincode}
      initial={{
        name: user?.fullName ?? '',
        email: '',
        phone: '',
        message: defaultQuestion(product.name, pincode),
      }}
      isSending={send.isPending}
      failure={send.error?.message ?? ''}
      onSend={(question) => send.mutate(question)}
    />
  );
}
