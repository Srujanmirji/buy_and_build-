import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { usePush } from '@/features/notifications/PushProvider';
import { Icon } from '@/features/ui/Icon';
import { standardEase, useReduceMotion } from '@/lib/motion';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** The thumb's run, and how long it takes: ToggleRow's movement on this card's larger track. */
const TRAVEL = 24;
const MOVE_MS = 200;

/**
 * The in-app opt-out (App Review 4.5.4; HIG, Managing notifications). Off tells
 * the server first, so a switch that says off never still gets pushes. When
 * the phone has refused, turning it on can only open Settings, and says so.
 * Drawn as one blue card that is the switch.
 */
export function PushSwitch() {
  const c = useColors();
  const push = usePush();
  const [isSaving, setIsSaving] = useState(false);
  // Shown while saving, so the switch doesn't flip back until the answer is in.
  const [pending, setPending] = useState<boolean | null>(null);
  const [error, setError] = useState('');
  const detail = push.isEnabled
    ? 'On for this phone'
    : push.isBlocked
      ? 'Off in your phone’s Settings'
      : 'Off';
  const isOn = pending ?? push.isEnabled;
  const isDisabled = !push.isReady || isSaving;

  const toggle = async (next: boolean) => {
    setError('');
    setIsSaving(true);
    try {
      setPending(next);
      await push.setEnabled(next);
    } catch (cause) {
      const message =
        cause instanceof Error ? cause.message : 'Could not change notifications. Try again.';
      setError(message);
      // The switch snaps back; VoiceOver has no live regions, so say why.
      AccessibilityInfo.announceForAccessibility(message);
    } finally {
      setIsSaving(false);
      setPending(null);
    }
  };

  return (
    <View>
      <Pressable
        onPress={() => void toggle(!isOn)}
        disabled={isDisabled}
        accessibilityRole="switch"
        accessibilityLabel="Push notifications"
        accessibilityHint={push.isBlocked && !push.isEnabled ? 'Opens Settings' : undefined}
        accessibilityState={{ checked: isOn, disabled: isDisabled }}
        accessibilityValue={{ text: detail }}
        style={({ pressed }) => [
          styles.card,
          { backgroundColor: c.properties },
          pressed && styles.pressed,
        ]}
      >
        <View style={[styles.plate, { backgroundColor: c.page }]}>
          <Icon name="bell" size={30} color={c.ink} />
        </View>
        <View style={styles.words}>
          <Text style={[textStyles.heading, { color: c.ink }]}>Push notifications</Text>
          <Text style={[textStyles.bodySmall, { color: c.ink }]}>{detail}</Text>
        </View>
        <Track isOn={isOn} />
      </Pressable>
      {error ? (
        <Text style={[textStyles.caption, { color: c.danger }]} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

/** Outlined in navy: grey alone is under 3:1 on the blue card. */
function Track({ isOn }: { isOn: boolean }) {
  const c = useColors();
  const isReduced = useReduceMotion();
  const [offset] = useState(() => new Animated.Value(isOn ? TRAVEL : 0));

  useEffect(() => {
    const move = Animated.timing(offset, {
      toValue: isOn ? TRAVEL : 0,
      duration: isReduced ? 0 : MOVE_MS,
      easing: standardEase,
      useNativeDriver: true,
    });
    move.start();
    return () => move.stop();
  }, [offset, isOn, isReduced]);

  return (
    <View style={[styles.track, { backgroundColor: isOn ? c.ink : c.muted, outlineColor: c.ink }]}>
      <Animated.View
        style={[styles.knob, { backgroundColor: c.page, transform: [{ translateX: offset }] }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 18,
    paddingHorizontal: 16,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  plate: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  words: { flex: 1 },
  track: { width: 60, height: 36, padding: 4, borderRadius: radius.pill, outlineWidth: 1.5 },
  knob: { width: 28, height: 28, borderRadius: radius.pill },
  pressed: { transform: [{ scale: 0.98 }] },
});
