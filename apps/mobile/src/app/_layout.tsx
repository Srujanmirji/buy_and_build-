import { useEffect, useSyncExternalStore } from 'react';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import { Manrope_700Bold, Manrope_800ExtraBold } from '@expo-google-fonts/manrope';
import { useFonts } from 'expo-font';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Appearance } from 'react-native';
import { Stack, router, useGlobalSearchParams, usePathname, useSegments, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { CartProvider } from '@/features/cart/cartStore';
import { LocationProvider } from '@/features/location/locationStore';
import { redirectFor, returnPath } from '@/lib/routeGuard';
import { ModalCloseButton } from '@/features/navigation/ModalCloseButton';
import { PushProvider } from '@/features/notifications/PushProvider';
import { PremiumPurchaseProvider } from '@/features/premium/PremiumPurchaseProvider';
import { sideSafeScreenLayout } from '@/features/navigation/sideSafeScreenLayout';
import { UpdateRequired } from '@/features/update/UpdateRequired';
import { useStackScreenOptions } from '@/features/navigation/useStackScreenOptions';
import { SessionProvider, useSession } from '@/lib/sessionContext';
import { isUpdateRequired, subscribe } from '@/lib/updateRequired';

/**
 * The app ships light only. app.json's `userInterfaceStyle` does this on
 * iPhone, but Android ignores it without expo-system-ui and follows the
 * phone's dark setting, which mixes dark and light on one screen.
 */
Appearance.setColorScheme('light');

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
  const { user, isRestoring, uncheckedReason } = useSession();
  const isUnchecked = uncheckedReason !== null;
  const segments = useSegments();
  // The first real segment: a group like "(tabs)" names no screen.
  const route = segments.find((segment) => !segment.startsWith('(')) ?? '';
  const path = returnPath(segments, usePathname());
  const params = useGlobalSearchParams<{ next?: string | string[] }>();
  const next = typeof params.next === 'string' ? params.next : undefined;

  useEffect(() => {
    const destination = redirectFor({
      isRestoring,
      isUnchecked,
      isSignedIn: user !== null,
      isOnboarded: user?.isOnboarded ?? false,
      route,
      path,
      next,
    });

    // `replace`, not `push`: the back button must not walk out of a gate.
    // The cast is safe because redirectFor only returns '/', '/auth…',
    // '/onboarding…' or a `next` that safeNext has checked is an in-app path.
    if (destination) router.replace(destination as Href, { withAnchor: true });
  }, [isRestoring, isUnchecked, user, route, path, next]);

  return <>{children}</>;
}

/** Properties is the root: a link straight into Materials still has it underneath, for Back. */
export const unstable_settings = { anchor: '(properties)' };

const modal = {
  presentation: 'fullScreenModal',
  headerShown: true,
  headerLeft: () => <ModalCloseButton />,
} as const;

export default function RootLayout() {
  const stackOptions = useStackScreenOptions();
  const isOutdated = useSyncExternalStore(subscribe, isUpdateRequired);
  // The website's faces. Nothing draws until they load, so no screen flashes
  // in the system font first; if they fail, the app still opens in it.
  const [isFontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  });
  if (!isFontsLoaded && !fontError) return null;
  if (isOutdated) {
    return (
      <>
        <StatusBar style="dark" />
        <UpdateRequired />
      </>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        {/* Inside the session: the account's own pincode is the default. */}
        <LocationProvider>
          <CartProvider>
            <SafeAreaProvider>
              <StatusBar style="dark" />
              <RouteGuard>
                <PushProvider>
                <PremiumPurchaseProvider>
                <Stack screenOptions={{ ...stackOptions, headerShown: false }} screenLayout={sideSafeScreenLayout}>
                  {/* Each section is its own tab bar; switching fades rather than slides. */}
                  <Stack.Screen name="(properties)" />
                  <Stack.Screen name="(materials)" options={{ animation: 'fade' }} />
                  <Stack.Screen name="(services)" options={{ animation: 'fade' }} />
                  {/* Full-screen modals cover the tab bar, the one place the HIG allows it. */}
                  <Stack.Screen name="auth" options={{ ...modal, title: '' }} />
                  {/* Titled here too: an account screen waiting on the session has not drawn its own yet. */}
                  <Stack.Screen name="checkout" options={{ ...modal, title: 'Checkout' }} />
                  <Stack.Screen name="sell/property" options={{ ...modal, title: 'Post your property' }} />
                  <Stack.Screen name="sell/service" options={{ ...modal, title: 'List your business' }} />
                  <Stack.Screen name="sell/posted" options={{ ...modal, headerLeft: () => null }} />
                  {/* The photo viewer draws its own black chrome, Close included. */}
                  <Stack.Screen name="photos/[code]" options={{ presentation: 'fullScreenModal', headerShown: false }} />
                </Stack>
                </PremiumPurchaseProvider>
                </PushProvider>
              </RouteGuard>
            </SafeAreaProvider>
          </CartProvider>
        </LocationProvider>
      </SessionProvider>
    </QueryClientProvider>
  );
}
