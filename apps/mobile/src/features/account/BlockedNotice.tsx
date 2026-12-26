import { router, useSegments } from 'expo-router';
import { ownListPath } from '@/features/navigation/sections';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { AccountBlock } from './accountBlock';

/**
 * What a blocked person is told: on Account, and in place of a form the server
 * would refuse. The reason is plain text. `onLeave` closes a sheet first, so it
 * does not stay over the help page. `isModal`: a page cannot be pushed over a
 * full-screen form on iPhone, so the form is replaced.
 */
export function BlockedNotice({
  block,
  onLeave,
  isModal = false,
}: {
  block: AccountBlock;
  onLeave?: () => void;
  isModal?: boolean;
}) {
  const c = useColors();
  const segments = useSegments();
  const help = () => {
    onLeave?.();
    if (isModal) router.replace('/support');
    else router.push(ownListPath(segments, '/support'));
  };

  return (
    <View style={styles.notice}>
      <View>
        <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
          Your account is blocked
        </Text>
        {block.since ? (
          <Text style={[textStyles.body, { color: c.muted }]}>{block.since}</Text>
        ) : null}
      </View>
      {block.reason ? (
        <View style={[styles.reason, { backgroundColor: c.dangerPale }]}>
          <Text style={[textStyles.noteStrong, { color: c.danger }]}>Why our team blocked it</Text>
          <Text style={[textStyles.rowTitle, { color: c.ink }]} selectable>
            {block.reason}
          </Text>
        </View>
      ) : null}
      <Button label="Help and support" onPress={help} />
    </View>
  );
}

const styles = StyleSheet.create({
  notice: { alignSelf: 'stretch', gap: 16 },
  reason: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 2,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
});
