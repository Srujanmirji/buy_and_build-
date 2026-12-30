import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Onest_400Regular, Onest_500Medium, Onest_600SemiBold, Onest_700Bold } from '@expo-google-fonts/onest';
import { useFonts } from 'expo-font';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StyleSheet, View, useColorScheme } from 'react-native';
import { DefaultTheme, Stack, ThemeProvider, router, useGlobalSearchParams, usePathname, useSegments, type Href } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { CartProvider } from '@/features/cart/cartStore';
import { LocationProvider } from '@/features/location/locationStore';
import { redirectFor, returnPath, safeNext } from '@/lib/routeGuard';
import { reportGlobalErrors } from '@/lib/reportError';
import { CrashScreen } from '@/features/errors/CrashScreen';
import { ModalCloseButton } from '@/features/navigation/ModalCloseButton';
import { isOverModal } from '@/features/navigation/overModal';
import { PushProvider } from '@/features/notifications/PushProvider';
import { isOpenedByPush } from '@/features/notifications/pushDevice';
import { PremiumPurchaseProvider } from '@/features/premium/PremiumPurchaseProvider';
import { sideSafeScreenLayout } from '@/features/navigation/sideSafeScreenLayout';
import { UpdateRequired } from '@/features/update/UpdateRequired';
import { Opening } from '@/features/welcome/Opening';
import { Welcome } from '@/features/welcome/Welcome';
import { createFirstOpen } from '@/features/welcome/firstOpen';
import { useStackScreenOptions } from '@/features/navigation/useStackScreenOptions';
import { readSessionToken } from '@/lib/session';
import { SessionProvider, useSession } from '@/lib/sessionContext';
import { themeOfRoute } from '@/lib/sectionTheme';
import { applyAppearance, savedAppearance } from '@/lib/appearance';
import { palettes, type Scheme } from '@/lib/theme';
import { SchemeContext, useScheme } from '@/lib/useColors';
import { isUpdateRequired, subscribe } from '@/lib/updateRequired';

// Before anything draws, so a dark app never opens with a light flash.
applyAppearance(savedAppearance());
reportGlobalErrors();

// Kept up until the fonts are ready, or the phone shows an empty screen between the two.
void SplashScreen.preventAutoHideAsync();

/** Opening a link goes straight from the phone's own opening picture to the page; a slower start shows ours meanwhile. */
const SLOW_START_MS = 400;

const firstOpen = createFirstOpen(SecureStore, readSessionToken);

/** The tab bars paint the router's background behind a screen that has not drawn yet, so it wears our colours. */
const routerThemeOf = (scheme: Scheme) => {
  const colors = palettes[scheme].neutral;
  return {
    ...DefaultTheme,
    dark: scheme === 'dark',
    colors: {
      ...DefaultTheme.colors,
      primary: colors.ink,
      background: colors.surface,
      card: colors.page,
      text: colors.ink,
      border: colors.line,
    },
  };
};
const routerThemes = { light: routerThemeOf('light'), dark: routerThemeOf('dark') };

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

/** The ground behind a screen that has not drawn yet, in the colour it is about to be. */
const groundOf = (scheme: Scheme, name: string) => ({
  backgroundColor: palettes[scheme][themeOfRoute(name) ?? 'neutral'].surface,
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
  const params = useGlobalSearchParams<{ next?: string | string[]; listing?: string }>();
  const path = returnPath(segments, usePathname(), params.listing);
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

    // Into a gate, `replace`: the back button must not walk out of it. Out of one,
    // `dismissTo`: the page that asked is usually still underneath, and `replace`
    // would put a second copy on top of it. With none there it replaces the gate.
    // The cast is safe because redirectFor only returns '/', '/auth…',
    // '/onboarding…' or a `next` that safeNext has checked is an in-app path.
    if (!destination) return;
    const leave = safeNext(destination) === null ? router.replace : router.dismissTo;
    leave(destination as Href, { withAnchor: true });
  }, [isRestoring, isUnchecked, user, route, path, next]);

  return <>{children}</>;
}

/** The router draws this if the app's own frame breaks. */
export { CrashScreen as ErrorBoundary };

/** Properties is the root: a link straight into Materials still has it underneath, for Back. */
export const unstable_settings = { anchor: '(properties)' };

/**
 * Every page draws its own header, Back or Close included, from its first moment:
 * a native one that the page then hides would flash and make the page jump.
 */
const modal = { presentation: 'fullScreenModal' } as const;

export default function RootLayout() {
  const scheme: Scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  // Null until the phone says whether this is the first open. A link or a tapped notification goes straight to its page, so only a plain launch is greeted.
  const path = usePathname();
  const [isPlainLaunch] = useState(() => path === '/' && !isOpenedByPush());
  const [isWelcome, setWelcome] = useState<boolean | null>(isPlainLaunch ? null : false);
  useEffect(() => {
    if (isPlainLaunch) void firstOpen.isFirstOpen().then(setWelcome);
  }, [isPlainLaunch]);
  // Nothing draws until they load, so no screen flashes
  // in the system font first; if they fail, the app still opens in it.
  const [isFontsLoaded, fontError] = useFonts({
    Onest_400Regular,
    Onest_500Medium,
    Onest_600SemiBold,
    Onest_700Bold,
  });
  const isLoaded = (isFontsLoaded || fontError !== null) && isWelcome !== null;
  // A plain launch plays the logo coming together, while the first page loads under it.
  const [isOpening, setOpening] = useState(isPlainLaunch);
  const endOpening = useCallback(() => setOpening(false), []);
  const [isSlow, setSlow] = useState(isPlainLaunch);
  useEffect(() => {
    if (isLoaded) return;
    const timer = setTimeout(() => setSlow(true), SLOW_START_MS);
    return () => clearTimeout(timer);
  }, [isLoaded]);
  // Chosen on the welcome page, before there was a router to open it with.
  const [wantsSignIn, setWantsSignIn] = useState(false);
  useEffect(() => {
    if (wantsSignIn) router.push('/auth');
  }, [wantsSignIn]);
  // Android learns of the link that opened it a moment late, so the path is asked again here.
  const hasLogo = isLoaded ? isOpening && path === '/' : isSlow;
  // The logo takes the phone's own picture down itself, once it stands in its place.
  useEffect(() => {
    if (isLoaded && !hasLogo) SplashScreen.hide();
  }, [isLoaded, hasLogo]);
  return (
    <SchemeContext.Provider value={scheme}>
      {isLoaded ? (
        // Always here, so the pages are not drawn again as the logo goes. Under it a screen reader must not reach them.
        <View
          collapsable={false}
          // Android's window stays white whatever the look: this keeps it from showing through a fade.
          style={[styles.pages, { backgroundColor: palettes[scheme].neutral.surface }]}
          accessibilityElementsHidden={hasLogo}
          importantForAccessibility={hasLogo ? 'no-hide-descendants' : 'auto'}
        >
          <Pages
            isWelcome={isWelcome}
            onWelcomed={(isSigningIn) => {
              void firstOpen.markSeen();
              setWelcome(false);
              setWantsSignIn(isSigningIn);
            }}
          />
        </View>
      ) : null}
      {hasLogo ? (
        <Opening
          queryClient={queryClient}
          hasWords={isFontsLoaded}
          isPageUp={isLoaded}
          onShown={SplashScreen.hide}
          onDone={endOpening}
        />
      ) : null}
    </SchemeContext.Provider>
  );
}

/** The welcome on the first open, then the app; an app too old for the server says only that. */
function Pages({
  isWelcome,
  onWelcomed,
}: {
  isWelcome: boolean;
  onWelcomed: (isSigningIn: boolean) => void;
}) {
  const scheme = useScheme();
  const stackOptions = useStackScreenOptions();
  const isOutdated = useSyncExternalStore(subscribe, isUpdateRequired);
  if (isOutdated) {
    return (
      <>
        <StatusBar style="auto" />
        <UpdateRequired />
      </>
    );
  }

  if (isWelcome) {
    return (
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <Welcome onBrowse={() => onWelcomed(false)} onSignIn={() => onWelcomed(true)} />
      </SafeAreaProvider>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        {/* Inside the session: the account's own pincode is the default. */}
        <LocationProvider>
          <CartProvider>
            <SafeAreaProvider>
              <StatusBar style="auto" />
              <RouteGuard>
                <PushProvider>
                <PremiumPurchaseProvider>
                <ThemeProvider value={routerThemes[scheme]}>
                <Stack
                  screenOptions={({ route, navigation }) => ({
                    ...stackOptions,
                    headerShown: false,
                    contentStyle: groundOf(scheme, route.name),
                    ...(isOverModal(navigation.getState().routes, route.key) ? modal : null),
                  })}
                  screenLayout={sideSafeScreenLayout}
                >
                  {/* Each section is its own tab bar; switching fades rather than slides. */}
                  <Stack.Screen name="(properties)" />
                  <Stack.Screen name="(materials)" options={{ animation: 'fade' }} />
                  <Stack.Screen name="(services)" options={{ animation: 'fade' }} />
                  {/* Links to these keep their section underneath, or Properties when opened cold. */}
                  <Stack.Screen name="properties/[code]" />
                  <Stack.Screen name="properties/[code]/photos" />
                  <Stack.Screen name="properties/projects/[code]" />
                  <Stack.Screen name="properties/builders/[slug]" />
                  <Stack.Screen name="material/[code]" />
                  <Stack.Screen name="material/[code]/ask" />
                  <Stack.Screen name="material/[code]/shops" />
                  <Stack.Screen name="material/[code]/photos" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
                  <Stack.Screen name="shop/[id]" />
                  <Stack.Screen name="services/[code]" />
                  <Stack.Screen name="services/[code]/work" />
                  <Stack.Screen name="services/[code]/photo" options={{ presentation: 'fullScreenModal', headerShown: false, animation: 'fade' }} />
                  <Stack.Screen name="services/experts/[code]" />
                  <Stack.Screen name="about" />
                  <Stack.Screen name="support/index" />
                  <Stack.Screen name="support/[code]" />
                  <Stack.Screen name="support/new" />
                  <Stack.Screen name="change-number" />
                  <Stack.Screen name="premium" options={{ title: 'Premium' }} />
                  {/* Full-screen modals cover the tab bar, the one place the HIG allows it. */}
                  <Stack.Screen name="auth" options={modal} />
                  {/* Switched off at launch, and still on the native header. */}
                  <Stack.Screen
                    name="checkout"
                    options={{ ...modal, title: 'Checkout', headerShown: true, headerLeft: () => <ModalCloseButton /> }}
                  />
                  <Stack.Screen name="sell/property" options={{ ...modal, title: 'Post your property' }} />
                  <Stack.Screen name="sell/service" options={{ ...modal, title: 'List your business' }} />
                  <Stack.Screen name="sell/add-job/[code]" options={modal} />
                  {/* The photo viewer draws its own chrome, Close included, and fades in over the photo that was tapped. */}
                  <Stack.Screen name="photos/[code]" options={{ presentation: 'fullScreenModal', headerShown: false, animation: 'fade' }} />
                </Stack>
                </ThemeProvider>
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

const styles = StyleSheet.create({ pages: { flex: 1 } });
