import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { Icon, type IconName } from '@/features/ui/Icon';
import { isOffline } from '@/lib/network';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

interface ListingsMessageProps {
  /** The space above it, which the design sets for each screen. */
  top: number;
  icon?: IconName;
  title: string;
  /** Grey, straight under the title: the filters that matched nothing. */
  line?: string;
  message: string;
  action?: { label: string; onPress: () => void };
  /** Read out as it appears: something the person was waiting for failed. */
  isAlert?: boolean;
}

/** Nothing to list (NoResults, SavedEmpty), left aligned under the page's own controls. */
export function ListingsMessage({ top, icon, title, line, message, action, isAlert = false }: ListingsMessageProps) {
  const c = useColors();
  return (
    <View style={{ marginTop: top }}>
      {icon ? (
        <View style={[styles.icon, icon === 'offline' && styles.offline]}>
          <Icon name={icon} size={40} color={c.muted} />
        </View>
      ) : null}
      <View
        // One stop when it fails; otherwise the title is a heading of its own.
        accessible={isAlert}
        accessibilityRole={isAlert ? 'alert' : undefined}
        accessibilityLiveRegion={isAlert ? 'polite' : 'none'}
      >
        <Text style={[textStyles.title, { color: c.ink }]} accessibilityRole={isAlert ? undefined : 'header'}>
          {title}
        </Text>
        {line ? <Text style={[textStyles.heading, styles.line, { color: c.muted }]}>{line}</Text> : null}
        <Text style={[textStyles.body, line ? styles.afterLine : styles.message, { color: c.inkSoft }]}>{message}</Text>
      </View>
      {action ? (
        <View style={isAlert ? styles.retry : styles.action}>
          <Button label={action.label} onPress={action.onPress} />
        </View>
      ) : null}
    </View>
  );
}

interface LoadFailedProps {
  top: number;
  error: unknown;
  /** Used when the phone is online: "Couldn't load your saved homes". */
  title: string;
  message: string;
  onRetry: () => void;
}

/** A list that did not load: the drawn offline message when that is the cause, the given words when it is not. */
export function LoadFailed({ top, error, title, message, onRetry }: LoadFailedProps) {
  const action = { label: 'Try again', onPress: onRetry };
  return isOffline(error) ? (
    <ListingsMessage
      top={top}
      icon="offline"
      title="You seem to be offline"
      message="Check your connection and try again."
      action={action}
      isAlert
    />
  ) : (
    <ListingsMessage top={top} title={title} message={message} action={action} isAlert />
  );
}

const styles = StyleSheet.create({
  icon: { alignItems: 'flex-start', marginBottom: 20 },
  offline: { marginLeft: -6 },
  line: { marginTop: 4 },
  message: { marginTop: 8 },
  afterLine: { marginTop: 16 },
  action: { marginTop: 24 },
  retry: { marginTop: 28 },
});
