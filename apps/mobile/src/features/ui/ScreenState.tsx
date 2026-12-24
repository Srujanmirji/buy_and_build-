import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { useColors } from '@/lib/useColors';
import { textStyles } from '@/lib/theme';

export interface ScreenStateAction {
  label: string;
  onPress: () => void;
}

export interface ScreenStateProps {
  /**
   * empty: nothing matched — say why and what to do next, never a blank page.
   * error: plain words, keep what the person chose, offer Try again.
   * offline: say what still works (Saved, Orders).
   */
  kind: 'empty' | 'error' | 'offline';
  title: string;
  message: string;
  action?: ScreenStateAction;
  secondaryAction?: ScreenStateAction;
}

/**
 * The empty, error and offline states, left aligned. Only offline has an icon:
 * a no-signal picture on a server error would name the wrong cause. Loading is
 * `LoadingSkeleton`. The tab bar stays in every state, so this fills the
 * screen's content area only.
 *
 * Error and offline are announced as they appear: a person using a screen
 * reader would otherwise not know the content they were waiting for failed.
 */
export function ScreenState({ kind, title, message, action, secondaryAction }: ScreenStateProps) {
  const c = useColors();
  const isAlert = kind !== 'empty';

  return (
    <View style={styles.box}>
      {kind === 'offline' ? (
        <View style={styles.icon}>
          <Icon name="offline" size={40} color={c.muted} />
        </View>
      ) : null}
      <View
        accessible
        accessibilityRole={isAlert ? 'alert' : undefined}
        accessibilityLiveRegion={isAlert ? 'polite' : 'none'}
        style={styles.words}
      >
        <Text style={[textStyles.title, { color: c.ink }]}>{title}</Text>
        <Text style={[textStyles.body, { color: c.inkSoft }]} selectable>
          {message}
        </Text>
      </View>
      {action || secondaryAction ? (
        <View style={[styles.actions, kind === 'offline' && styles.afterOffline]}>
          {action ? <Button label={action.label} onPress={action.onPress} /> : null}
          {secondaryAction ? (
            <Button label={secondaryAction.label} onPress={secondaryAction.onPress} variant="secondary" />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 48, gap: 20 },
  // Pulled out so the drawing, not its box, lines up with the words.
  icon: { marginLeft: -6 },
  words: { gap: 8 },
  actions: { gap: 8, marginTop: 4, alignSelf: 'stretch' },
  afterOffline: { marginTop: 8 },
});
