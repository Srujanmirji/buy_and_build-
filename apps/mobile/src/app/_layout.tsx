import { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack, router, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { CartProvider } from '@/features/cart/cartStore';
import { LocationProvider } from '@/features/location/locationStore';
import { redirectFor } from '@/lib/routeGuard';
import { SessionProvider, useSession } from '@/lib/sessionContext';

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

/**
 * One place decides where a person may be.
 *
 * The decision itself is in `lib/routeGuard.ts` and tested there. This is the
 * part that needs a component: the current route, and the redirect. It sits
 * inside the provider because it reads the session, and above the Stack so
 * every route is covered — including ones that do not exist yet.
 *
 * A client-side gate shapes the journey; it does not secure anything. An
 * endpoint that should refuse an unfinished account has to say so itself.
 */
function RouteGuard({ children }: { children: React.ReactNode }) {
  const { user, isRestoring } = useSession();
  const segments = useSegments();
  const route = segments[0] ?? '';

  useEffect(() => {
    const destination = redirectFor({
      isRestoring,
      isSignedIn: user !== null,
      isOnboarded: user?.isOnboarded ?? false,
      route,
    });

    // `replace`, not `push`: the back button must not walk out of a gate.
    if (destination) router.replace(destination);
  }, [isRestoring, user, route]);

  return <>{children}</>;
}

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        {/* Inside the session: the account's own pincode is the default. */}
        <LocationProvider>
          <CartProvider>
            <SafeAreaProvider>
              <StatusBar style="dark" />
              <RouteGuard>
                <Stack screenOptions={{ headerShown: false }} />
              </RouteGuard>
            </SafeAreaProvider>
          </CartProvider>
        </LocationProvider>
      </SessionProvider>
    </QueryClientProvider>
  );
}
