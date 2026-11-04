import { Tabs } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Icon, type IconName } from '@/features/ui/Icon';
import { colors, fonts, radius } from '@/lib/theme';

/**
 * The website's bottom bar on a phone: Home, Properties, Materials, Services,
 * Account. The chosen tab sits on a pale chip in action orange, as there.
 * Detail screens open over it from the root stack.
 */
const TABS: readonly { name: string; title: string; icon: IconName; hasHeader: boolean }[] = [
  { name: 'index', title: 'Home', icon: 'home', hasHeader: false },
  { name: 'properties', title: 'Properties', icon: 'building', hasHeader: true },
  { name: 'materials', title: 'Materials', icon: 'box', hasHeader: true },
  { name: 'services', title: 'Services', icon: 'briefcase', hasHeader: true },
  { name: 'account', title: 'Account', icon: 'user', hasHeader: true },
];

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.action,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: styles.label,
        tabBarStyle: styles.bar,
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.ink,
        headerTitleStyle: { fontFamily: fonts.headingBold, color: colors.ink },
        sceneStyle: { backgroundColor: colors.page },
      }}
    >
      {TABS.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            headerShown: tab.hasHeader,
            tabBarIcon: ({ color, focused }) => (
              <View style={[styles.chip, focused && styles.chipOn]}>
                <Icon name={tab.icon} size={22} color={color} />
              </View>
            ),
          }}
        />
      ))}
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: { backgroundColor: colors.surface, borderTopColor: colors.border },
  label: { fontSize: 11, fontFamily: fonts.semibold },
  chip: { paddingHorizontal: 14, paddingVertical: 3, borderRadius: radius.pill },
  chipOn: { backgroundColor: colors.actionPale },
});
