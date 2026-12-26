import {
  useContext,
  useEffect,
  useEffectEvent,
  createContext,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import {
  Animated,
  AppState,
  Keyboard,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FullWindowOverlay } from 'react-native-screens';
import { Icon } from '@/features/ui/Icon';
import { InsideSheet } from '@/features/ui/insideSheet';
import { useScrollIntoView } from '@/features/ui/useFieldInView';
import { isDragToClose, isFirstInLine, joinLine, leaveLine, watchLine } from '@/lib/keyboardSheet';
import { standardEase, useReduceMotion } from '@/lib/motion';
import { minTouch, pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { useKeyboardCover } from '@/lib/useKeyboardInset';

export interface SheetProps {
  isVisible: boolean;
  title: string;
  /** Asks to close: Close, the dimmed page, a drag down or Android Back. Ignore it to stay open. */
  onClose: () => void;
  /** For a sheet with a step inside it: Android Back steps back instead of closing. */
  onBack?: () => void;
  /** iPhone shows it as "Reset" beside Close; Android as "Clear all". */
  onReset?: () => void;
  children: ReactNode;
  /** A pinned main action under the content ("Show 24 homes"). */
  footer?: ReactNode;
  /** For `ConfirmSheet`: on iPhone, sits over whatever is up, another sheet included. */
  isOverlay?: boolean;
}

const isIos = process.env.EXPO_OS === 'ios';
const ENTER_MS = 260;
const EXIT_MS = 200;
const FADE_MS = 150;
/** iOS needs a moment to take one `Modal` away before it will present the next. */
const LEAVE_MS = 100;

/**
 * A sheet over the current screen (filters, contact owner, a lead). One look on
 * both phones: as tall as its content up to 90%, scrolling after that, and it
 * sits on the keyboard. It draws itself in a see-through `Modal`.
 *
 * Stacking: iOS will not present a second `Modal` beside one that is up. A
 * `ConfirmSheet` is therefore drawn in a window overlay there, so it may be put
 * anywhere. Any other sheet shown over a sheet must be rendered inside it;
 * a sheet rendered outside waits for the one before it to close.
 */
export function Sheet({ isVisible, isOverlay = false, ...body }: SheetProps) {
  const isInside = useContext(InsideSheet);
  const [isMounted, setMounted] = useState(isVisible);
  if (isVisible && !isMounted) setMounted(true);
  const isUp = useTurn(isMounted, isIos && !isInside && !isOverlay);
  // Closed while still waiting for its turn: there is nothing to slide away.
  if (!isVisible && isMounted && !isUp) setMounted(false);

  // Otherwise Android gives the page's field its keyboard back when the sheet closes, over what was just chosen.
  useEffect(() => {
    if (isVisible) Keyboard.dismiss();
  }, [isVisible]);

  const sheet = <SheetBody {...body} isOpen={isVisible} setMounted={setMounted} />;

  if (isIos && isOverlay) {
    return isMounted ? (
      <FullWindowOverlay unstable_accessibilityContainerViewIsModal>{sheet}</FullWindowOverlay>
    ) : null;
  }
  return (
    <Modal
      visible={isUp}
      animationType="none"
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={body.onBack ?? body.onClose}
    >
      {sheet}
    </Modal>
  );
}

/** True when this sheet may be presented: queued ones wait for those before them to leave. */
function useTurn(isWanted: boolean, isQueued: boolean): boolean {
  const [sheet] = useState(() => ({}));
  const isFirst = useSyncExternalStore(watchLine, () => isFirstInLine(sheet));
  useEffect(() => {
    if (!isWanted || !isQueued) return;
    joinLine(sheet);
    return () => {
      setTimeout(leaveLine, LEAVE_MS, sheet);
    };
  }, [sheet, isWanted, isQueued]);
  return isWanted && (!isQueued || isFirst);
}

const ShowView = createContext<(view: View) => void>(() => {});

/**
 * Inside a `Sheet`: wrap something that appears below the fold, such as a form
 * a link opens. The sheet scrolls it into sight once, when it is first drawn.
 */
export function ShowInSheet({ children }: { children: ReactNode }) {
  const show = useContext(ShowView);
  const view = useRef<View>(null);
  const isShown = useRef(false);
  return (
    <View
      ref={view}
      collapsable={false}
      onLayout={() => {
        if (isShown.current) return;
        isShown.current = true;
        // A frame later, when the scroll view knows its new height.
        requestAnimationFrame(() => view.current && show(view.current));
      }}
    >
      {children}
    </View>
  );
}

type SheetBodyProps = Omit<SheetProps, 'isVisible' | 'isOverlay'> & {
  isOpen: boolean;
  setMounted: (isMounted: boolean) => void;
};

/** Mounted afresh each time the sheet opens, so it always slides in from the bottom. */
function SheetBody({
  isOpen,
  setMounted,
  title,
  onClose,
  onReset,
  children,
  footer,
}: SheetBodyProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const keyboard = useKeyboardCover(false);
  const isReduced = useReduceMotion();
  const [progress] = useState(() => new Animated.Value(0));
  const { drag, dragHandlers } = useDragToClose(onClose);
  const { scrollProps, showView } = useScrollIntoView(keyboard > 0);
  useKeyboardForAutoFocus();

  useEffect(() => {
    const move = Animated.timing(progress, {
      toValue: isOpen ? 1 : 0,
      duration: isReduced ? FADE_MS : isOpen ? ENTER_MS : EXIT_MS,
      easing: standardEase,
      useNativeDriver: true,
    });
    move.start(({ finished }) => {
      if (finished && !isOpen) setMounted(false);
    });
    return () => move.stop();
  }, [progress, isOpen, isReduced, setMounted]);

  const slide = progress.interpolate({ inputRange: [0, 1], outputRange: [height, 0] });
  return (
    <View
      collapsable={false}
      style={[styles.root, { paddingTop: insets.top, paddingBottom: keyboard }]}
    >
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Close"
      >
        <Animated.View
          style={[styles.scrim, { backgroundColor: c.sheetScrim, opacity: progress }]}
        />
      </Pressable>
      <Animated.View
        style={[
          styles.panel,
          {
            backgroundColor: c.surface,
            paddingBottom: keyboard > 0 ? 16 : Math.max(24, insets.bottom + 8),
          },
          isReduced
            ? { opacity: progress, transform: [{ translateY: drag }] }
            : { transform: [{ translateY: Animated.add(slide, drag) }] },
        ]}
        accessibilityViewIsModal
        onAccessibilityEscape={onClose}
      >
        <View {...dragHandlers}>
          <View style={[styles.handle, { backgroundColor: c.controlLine }]} />
          <SheetHeader title={title} onClose={onClose} onReset={onReset} />
        </View>
        <InsideSheet.Provider value>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            {...scrollProps}
          >
            <ShowView.Provider value={(view) => showView(view, !isReduced)}>{children}</ShowView.Provider>
          </ScrollView>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </InsideSheet.Provider>
      </Animated.View>
    </View>
  );
}

/**
 * Android ignores an `autoFocus` field that asks for the keyboard before the
 * Modal's window can take it: the field gets the cursor, and no keyboard. So it
 * asks again once the page's window has lost the focus ("blur") and the sheet's
 * has had a moment to get it. Focusing a field that has the focus does nothing,
 * so it is blurred first.
 */
function useKeyboardForAutoFocus() {
  useEffect(() => {
    if (process.env.EXPO_OS !== 'android') return;
    let wait: ReturnType<typeof setTimeout> | undefined;
    const windowChange = AppState.addEventListener('blur', () => {
      windowChange.remove();
      wait = setTimeout(() => {
        const field = TextInput.State.currentlyFocusedInput();
        if (!field || Keyboard.isVisible()) return;
        field.blur();
        field.focus();
      }, ENTER_MS);
    });
    return () => {
      windowChange.remove();
      clearTimeout(wait);
    };
  }, []);
}

function SheetHeader({
  title,
  onClose,
  onReset,
}: Pick<SheetProps, 'title' | 'onClose' | 'onReset'>) {
  const c = useColors();
  return (
    <View style={styles.header}>
      <Text
        style={[textStyles.titleSmall, styles.title, { color: c.ink }]}
        accessibilityRole="header"
      >
        {title}
      </Text>
      {onReset ? (
        <Pressable
          onPress={onReset}
          accessibilityRole="button"
          style={({ pressed }) => [styles.reset, pressed && styles.pressed]}
        >
          <Text style={[textStyles.label, { color: c.ink }]} numberOfLines={1}>
            {isIos ? 'Reset' : 'Clear all'}
          </Text>
        </Pressable>
      ) : null}
      <Pressable
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Close"
        style={({ pressed }) => [
          styles.close,
          { backgroundColor: c.page },
          pressed && styles.pressed,
        ]}
      >
        <Icon name="close" size={24} color={c.ink} />
      </Pressable>
    </View>
  );
}

/** Dragging the handle or the title down moves the sheet with the finger, and far enough asks to close. */
function useDragToClose(onClose: () => void) {
  const [drag] = useState(() => new Animated.Value(0));
  const [asked, setAsked] = useState(0);
  // The gesture is built once, so it asks through state and an effect reaches the latest `onClose`.
  const close = useEffectEvent(onClose);
  useEffect(() => {
    if (asked > 0) close();
  }, [asked]);

  const [responder] = useState(() => {
    // The wait lets a sheet that does close leave from where it was let go; one that stays comes back.
    const settle = (delay: number) =>
      Animated.timing(drag, {
        toValue: 0,
        delay,
        duration: FADE_MS,
        useNativeDriver: true,
      }).start();
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, { dx, dy }) => dy > 6 && dy > Math.abs(dx),
      onPanResponderMove: (_, { dy }) => drag.setValue(Math.max(0, dy)),
      onPanResponderRelease: (_, { dy, vy }) => {
        const isAsking = isDragToClose(dy, vy);
        if (isAsking) setAsked((count) => count + 1);
        settle(isAsking ? EXIT_MS : 0);
      },
      onPanResponderTerminate: () => settle(0),
    });
  });
  return { drag, dragHandlers: responder.panHandlers };
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  scrim: { flex: 1 },
  panel: {
    maxHeight: '90%',
    flexShrink: 1,
    paddingTop: 8,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
  },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: radius.pill, marginBottom: 2 },
  header: {
    minHeight: minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: pageEdge,
  },
  // Takes what the buttons leave: a long title wraps instead of squeezing them.
  title: { flex: 1 },
  reset: {
    flexShrink: 0,
    minHeight: minTouch,
    minWidth: minTouch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  close: {
    width: minTouch,
    height: minTouch,
    borderRadius: radius.pill,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.75 },
  // Only as tall as what is in it, and gives way first when the sheet is at its limit.
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { paddingHorizontal: pageEdge, paddingTop: 12, paddingBottom: 4, gap: 16 },
  footer: { paddingHorizontal: pageEdge, paddingTop: 12 },
});
