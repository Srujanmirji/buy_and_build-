import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/features/ui/Icon';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** The navy card under the projects, to the list of builders (board ProjectsAll). */
export function BrowseBuilders() {
  const c = useColors();
  return (
    <Pressable
      onPress={() => router.push('/builders')}
      accessibilityRole="button"
      accessibilityLabel="Browse builders, See who builds near you and all their projects"
      style={({ pressed }) => [styles.card, { backgroundColor: c.ink }, pressed && styles.pressed]}
    >
      <Icon name="floors" size={32} color={c.onInk} />
      <View style={styles.words}>
        <Text style={[textStyles.heading, { color: c.onInk }]}>Browse builders</Text>
        <Text style={[textStyles.note, { color: c.onInk }]}>
          See who builds near you and all their projects
        </Text>
      </View>
      <Icon name="chevronRight" size={22} color={c.onInk} />
    </Pressable>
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
  words: { flex: 1 },
  pressed: { opacity: 0.75 },
});
