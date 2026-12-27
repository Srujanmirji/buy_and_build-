import { useState, type ReactNode } from 'react';
import { useIsFetching } from '@tanstack/react-query';
import { StyleSheet, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { HousePanel } from '@/features/ui/HousePanel';
import type { IconName } from '@/features/ui/Icon';
import { pageEdge } from '@/lib/theme';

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
  art?: ReactNode;
  /** In place of the kind's own icon. */
  icon?: IconName;
}

const ICONS = { empty: 'search', error: 'warning', offline: 'offline' } as const;

/**
 * The empty, error and offline states. Loading is `LoadingSkeleton`.
 * The tab bar stays in every state, so this fills the screen's content area only.
 *
 * Error and offline are announced as they appear: a person using a screen
 * reader would otherwise not know the content they were waiting for failed.
 */
export function ScreenState({
  kind,
  title,
  message,
  action,
  secondaryAction,
  art,
  icon,
}: ScreenStateProps) {
  // Try again answers at once: its button is busy while anything is being asked for.
  const [isTried, setTried] = useState(false);
  const isAsking = useIsFetching() > 0;
  return (
    <View style={styles.box}>
      <HousePanel
        look={kind === 'error' ? 'danger' : 'tint'}
        art={art}
        icon={icon ?? ICONS[kind]}
        title={title}
        message={message}
        isAlert={kind !== 'empty'}
      >
        {action || secondaryAction ? (
          <>
            {action ? (
              <Button
                label={action.label}
                isLoading={kind !== 'empty' && isTried && isAsking}
                onPress={() => {
                  setTried(true);
                  action.onPress();
                }}
              />
            ) : null}
            {secondaryAction ? (
              <Button
                label={secondaryAction.label}
                onPress={secondaryAction.onPress}
                variant="secondary"
              />
            ) : null}
          </>
        ) : null}
      </HousePanel>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: pageEdge, paddingVertical: 24 },
});
