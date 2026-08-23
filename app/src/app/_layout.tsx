import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SessionProvider } from '@/lib/sessionContext';

/**
 * Created once, outside the component, so a re-render does not throw away the
 * cache along with every request in flight.
 */
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // A phone loses signal in lifts, tunnels and basements. One quiet retry
      // is worth more here than on a desktop.
      retry: 1,
      staleTime: 30_000,
    },
  },
});

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <SafeAreaProvider>
          <StatusBar style="dark" />
          <Stack screenOptions={{ headerShown: false }} />
        </SafeAreaProvider>
      </SessionProvider>
    </QueryClientProvider>
  );
}
