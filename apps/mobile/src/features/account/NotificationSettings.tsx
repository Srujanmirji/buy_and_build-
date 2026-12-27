import { Redirect, useSegments } from 'expo-router';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { accountPath } from '@/features/navigation/sections';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { isPushAvailable } from '@/features/notifications/pushDevice';
import { SessionGate } from '@/features/session/SessionGate';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { TextLink } from '@/features/ui/TextLink';
import { pageEdge } from '@/lib/theme';
import { useSession } from '@/lib/sessionContext';
import { useColors } from '@/lib/useColors';
import { NoteLine } from './NoteLine';
import { PushSwitch } from './PushSwitch';

/** One switch for this phone. The server keeps no choice by topic, so the phone's own settings hold the rest. */
export function NotificationSettings() {
  const { user, isRestoring, uncheckedReason } = useSession();
  const segments = useSegments();
  // Nothing here works without push, so a link to it goes to Account.
  if (!isPushAvailable || (!isRestoring && !user && uncheckedReason === null)) return <Redirect href={accountPath(segments)} />;
  return (
    <SessionGate>
      <Page />
    </SessionGate>
  );
}

function Page() {
  const c = useColors();
  const tabSpace = useTabBarSpace();
  const { isScrolled, scrolling } = useScrolled();
  return (
    <View style={[styles.fill, { backgroundColor: c.surface }]}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: PAGE_END + tabSpace }}
        {...scrolling}
      >
        <ScreenHeader leading="back" title="Notification settings" />
        <View style={styles.sides}>
          <PushSwitch />
          <NoteLine icon="info" text="Sign-in codes come by text, whatever you choose here." />
          <View style={styles.link}>
            <TextLink label="Open phone settings" onPress={() => void Linking.openSettings()} />
          </View>
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sides: { paddingHorizontal: pageEdge, paddingTop: 14, gap: 16 },
  link: { alignItems: 'center' },
});
