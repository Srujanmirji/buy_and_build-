import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState, Linking, StyleSheet, Text, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import { router, useSegments, type Href } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { openSitePage } from '@/features/account/legalLinks';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { reachable } from './inbox';
import { Button } from '@/features/ui/Button';
import { Icon, type IconName } from '@/features/ui/Icon';
import { Sheet } from '@/features/ui/Sheet';
import { useSession } from '@/lib/sessionContext';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
import { removePushDevice } from './notifications.client';
import {
  createTapRouter,
  enableStep,
  shouldOffer,
  shouldRegister,
  tapMethod,
  within,
  type Permission,
  type PushPrefs,
} from './push';
import {
  createChannel,
  isPushAvailable,
  pushPrefs,
  pushRegistrar,
  pushToken,
  readPermission,
  REMOVE_WAIT_MS,
  requestPermission,
  tokenToRemove,
} from './pushDevice';

/**
 * How long the card waits after the screen it follows. iOS will not present a
 * sheet while checkout's full-screen modal is still closing, and React Native
 * 0.86's InteractionManager no longer waits for native transitions.
 */
// ponytail: a fixed delay, not the transition's end; present from the order screen's focus if a slow phone misses it.
const OFFER_DELAY_MS = 700;

interface PushValue {
  /** False until this phone's answer and preferences have been read. */
  isReady: boolean;
  /** Pushes reach this phone: the phone allows them and Account has not switched them off. */
  isEnabled: boolean;
  /** The phone has refused, so only its Settings can turn push back on. */
  isBlocked: boolean;
  /** The Account switch. Switching off throws if the server cannot be told; the switch stays on. */
  setEnabled: (isOn: boolean) => Promise<void>;
  /** After a first order or saved search: the card, if this is the moment for it. */
  offer: () => void;
}

const PushContext = createContext<PushValue | null>(null);

/**
 * Push on this phone (PHASE1_PLAN N4): registering it, the card that asks,
 * the Account switch, and opening what a tapped push names. The decisions are
 * in `push.ts` and tested there.
 *
 * Inside the session (registration follows the person) and around the
 * navigator (a tap navigates).
 */
export function PushProvider({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const userId = user?.id ?? null;
  const queryClient = useQueryClient();
  const [prefs, setPrefs] = useState<PushPrefs | null>(null);
  const [permission, setPermission] = useState<Permission | null>(null);
  const [isOffering, setIsOffering] = useState(false);
  /** Bumped when a switch-off fails, so registration starts again under a switch that is still on. */
  const [restarts, setRestarts] = useState(0);

  const refreshPermission = useCallback(
    () =>
      readPermission()
        .catch((): Permission => ({ granted: false, canAskAgain: false }))
        .then(setPermission),
    [],
  );

  useEffect(() => {
    void createChannel().catch(() => undefined);
    void pushPrefs
      .read()
      .catch(() => ({ hasAsked: false, isOff: false }))
      .then(setPrefs);
    void refreshPermission();
    // The answer can change in Settings while the app is in the background.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshPermission();
    });
    return () => subscription.remove();
  }, [refreshPermission]);

  const canRegister =
    userId !== null &&
    prefs !== null &&
    permission !== null &&
    shouldRegister({ isSignedIn: true, prefs, permission });

  // On start signed in, on sign-in (a new user id), when allowed, and when the
  // phone's token changes. Switching off and signing out release the
  // registrar, which stops it until this starts it again.
  useEffect(() => {
    if (userId === null) {
      // Signed out by a 401 the session is already gone, so the server can't be
      // told; the token stays registered until it is replaced (N1's limit).
      void pushRegistrar.release();
      return;
    }
    if (!canRegister || !isPushAvailable) return;
    pushRegistrar.start();
    const registerToken = (device?: Notifications.DevicePushToken) =>
      void pushRegistrar.register(userId, () => pushToken(device)).catch(() => undefined);
    registerToken();
    const subscription = Notifications.addPushTokenListener(registerToken);
    return () => subscription.remove();
  }, [canRegister, userId, restarts]);

  // A push that arrives while the app is open refreshes the inbox and the bell.
  useEffect(() => {
    const subscription = Notifications.addNotificationReceivedListener(
      () => void queryClient.invalidateQueries({ queryKey: ['notifications'] }),
    );
    return () => subscription.remove();
  }, [queryClient]);

  // Taps, both while running and the one that launched the app; the hook
  // reports each, and the router opens each once.
  const segments = useSegments();
  const [routeTap] = useState(() =>
    createTapRouter((tapped, from) => {
      const destination = reachable(tapped, MATERIALS_ORDERING);
      if ('app' in destination) router[tapMethod(from, destination.app)](destination.app as Href, { withAnchor: true });
      else openSitePage(destination.site);
    }),
  );
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    routeTap(
      { id: response.notification.request.identifier, data: response.notification.request.content.data },
      segments,
    );
  }, [response, routeTap, segments]);

  const offerTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const offer = useCallback(() => {
    if (prefs === null || permission === null || !shouldOffer(prefs, permission, isPushAvailable)) return;
    // An order and a saved search close together show one card, not two.
    if (offerTimer.current !== null) return;
    offerTimer.current = setTimeout(() => setIsOffering(true), OFFER_DELAY_MS);
  }, [prefs, permission]);

  const markAsked = useCallback(async () => {
    await pushPrefs.markAsked().catch(() => undefined);
    setPrefs((current) => current && { ...current, hasAsked: true });
  }, []);

  const answer = useCallback(
    async (isYes: boolean) => {
      setIsOffering(false);
      await markAsked();
      if (!isYes) return;
      // Registration follows from the new permission.
      try {
        setPermission(await requestPermission());
      } catch {
        void refreshPermission();
      }
    },
    [markAsked, refreshPermission],
  );

  const setEnabled = useCallback(
    async (isOn: boolean) => {
      if (!isOn) {
        // The server first: if it cannot be told, pushes would keep coming
        // to a switch that says off, so any failure leaves the switch on.
        try {
          const token = await within(tokenToRemove(), REMOVE_WAIT_MS);
          if (token !== null) await within(removePushDevice(token), REMOVE_WAIT_MS);
        } catch {
          setRestarts((count) => count + 1);
          throw new Error('Could not turn off notifications. Check your connection and try again.');
        }
        await pushPrefs.setOff(true);
        setPrefs((current) => current && { ...current, isOff: true });
        return;
      }
      await pushPrefs.setOff(false);
      setPrefs((current) => current && { ...current, isOff: false });
      const step = enableStep(permission ?? (await readPermission()));
      if (step === 'settings') {
        await Linking.openSettings();
        return;
      }
      if (step === 'ask') {
        await markAsked();
        setPermission(await requestPermission());
      }
    },
    [permission, markAsked],
  );

  const value = useMemo<PushValue>(
    () => ({
      isReady: prefs !== null && permission !== null,
      isEnabled: prefs !== null && permission !== null && permission.granted && !prefs.isOff,
      isBlocked: permission !== null && !permission.granted && !permission.canAskAgain,
      setEnabled,
      offer,
    }),
    [prefs, permission, setEnabled, offer],
  );

  return (
    <PushContext.Provider value={value}>
      {children}
      {isOffering ? <PushCard onAnswer={(isYes) => void answer(isYes)} /> : null}
    </PushContext.Provider>
  );
}

export function usePush(): PushValue {
  const value = useContext(PushContext);
  if (!value) throw new Error('usePush must be used inside a PushProvider');
  return value;
}

const ASKS_FOR: readonly { icon: IconName; words: string }[] = [
  ...(MATERIALS_ORDERING ? [{ icon: 'box' as const, words: 'When an order is out for delivery or delivered' }] : []),
  { icon: 'search', words: 'When new listings match a saved search' },
  { icon: 'tag', words: 'When your listing is approved' },
  { icon: 'message', words: 'When support replies' },
];

/**
 * The reason first, then the phone's own prompt (screen 20, approved
 * 2026-11-19). "Continue", not "Allow": the next screen is the system's
 * (HIG, Privacy). "Not now" is an equal way out (Android, Request runtime
 * permissions), and it is not asked again.
 */
function PushCard({ onAnswer }: { onAnswer: (isYes: boolean) => void }) {
  const c = useColors();
  return (
    <Sheet
      isVisible
      title="Notifications"
      onClose={() => onAnswer(false)}
      footer={
        <View style={styles.footer}>
          <Button label="Continue" onPress={() => onAnswer(true)} />
          <Button label="Not now" variant="secondary" onPress={() => onAnswer(false)} />
        </View>
      }
    >
      <View style={styles.ask}>
        <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
          Hear about it on this phone
        </Text>
        <View style={styles.reasons}>
          {ASKS_FOR.map(({ icon, words }, at) => (
            <View key={words} style={[styles.reason, at > 0 && [styles.divided, { borderTopColor: c.line }]]}>
              <View style={[styles.plate, { backgroundColor: c.propertiesPale }]}>
                <Icon name={icon} size={22} color={c.ink} />
              </View>
              <Text style={[textStyles.label, styles.words, { color: c.ink }]}>{words}</Text>
            </View>
          ))}
        </View>
        <Text style={[textStyles.note, styles.after, { color: c.muted }]}>
          Your phone asks next. You can turn these off any time in Account.
        </Text>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  footer: { gap: 10 },
  // The heading sits close under the sheet's title, as drawn.
  ask: { marginTop: -10 },
  reasons: { marginTop: 8 },
  reason: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 4 },
  divided: { borderTopWidth: 1 },
  plate: { width: 44, height: 44, borderRadius: radius.control, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1 },
  after: { marginTop: 8 },
});
