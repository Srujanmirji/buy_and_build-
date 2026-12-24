import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { HousePanel } from '@/features/ui/HousePanel';
import type { IconName } from '@/features/ui/Icon';
import type { SectionTone } from '@/features/ui/tone';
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
  /** The section's colour. Blue, as on the app's own pages, when not said. */
  tone?: SectionTone;
  art?: ReactNode;
  /** In place of the kind's own icon. */
  icon?: IconName;
  /** A larger icon tile: see `HousePanel`. */
  hasLargeIcon?: boolean;
  /** A white house, for a section home whose ground is already the section's colour. */
  isOnColour?: boolean;
}

const ICONS = { empty: 'home', error: 'refresh', offline: 'offline' } as const;

/**
 * The empty, error and offline states, in a house. Loading is `LoadingSkeleton`.
 * The tab bar stays in every state, so this fills the screen's content area only.
 *
 * Error and offline are announced as they appear: a person using a screen
 * reader would otherwise not know the content they were waiting for failed.
 */
export function ScreenState({ kind, title, message, action, secondaryAction, tone = 'properties', art, icon, hasLargeIcon, isOnColour }: ScreenStateProps) {
  return (
    <View style={styles.box}>
      <HousePanel tone={tone} art={art} icon={icon ?? ICONS[kind]} hasLargeIcon={hasLargeIcon} title={title} message={message} isAlert={kind !== 'empty'} isOnColour={isOnColour}>
        {action || secondaryAction ? (
          <>
            {action ? <Button label={action.label} onPress={action.onPress} /> : null}
            {secondaryAction ? (
              <Button label={secondaryAction.label} onPress={secondaryAction.onPress} variant="secondary" />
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
