import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/features/ui/Button';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { PROJECT_CARD_HEIGHT, PROJECT_CARD_WIDTH, ProjectCardView } from './ProjectCardView';
import { useProjects } from './useProjects';

/** Page 2 runs Home's blue this far down behind the projects, then the page's own ground. */
const BLUE_DEPTH = 280;

/**
 * The newest building projects in a city ('' for all), in place of the featured
 * home while Home's Projects chip is on. The app has no project search yet.
 */
export function NewProjects({ cityName }: { cityName: string }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const projects = useProjects(cityName, true);
  const where = cityName || 'your area';
  const items = projects.data?.items ?? [];
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };

  const content = () => {
    if (projects.isPending) {
      return (
        <View accessible accessibilityRole="progressbar" accessibilityLabel="Loading projects" style={[styles.row, sides]}>
          {[0, 1].map((index) => (
            <View key={index} style={[styles.skeleton, { backgroundColor: c.raised }]} />
          ))}
        </View>
      );
    }
    if (projects.data === undefined) {
      return (
        <View style={sides}>
          <View accessibilityRole="alert" style={[styles.message, { backgroundColor: c.page }]}>
            <Text style={[textStyles.body, { color: c.ink }]}>Couldn’t load new projects.</Text>
            <Button label="Try again" variant="secondary" onPress={() => void projects.refetch()} />
          </View>
        </View>
      );
    }
    if (items.length === 0) {
      return <Text style={[textStyles.body, sides, { color: c.ink }]}>{`No new projects in ${where} yet.`}</Text>;
    }
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.row, sides]}>
        {items.map((project) => (
          <ProjectCardView key={project.projectCode} project={project} />
        ))}
      </ScrollView>
    );
  };

  return (
    <View style={styles.section}>
      <View style={[styles.blue, { backgroundColor: c.properties }]} />
      <Text accessibilityRole="header" style={[textStyles.titleSmall, styles.title, sides, { color: c.ink }]}>
        {`New projects in ${where}`}
      </Text>
      {content()}
    </View>
  );
}

const styles = StyleSheet.create({
  // A hair up, or a seam shows under the blue block above.
  section: { marginTop: -1, overflow: 'hidden' },
  blue: { position: 'absolute', top: 0, left: 0, right: 0, height: BLUE_DEPTH },
  title: { paddingTop: 26, paddingBottom: 14, marginBottom: 0 },
  row: { flexDirection: 'row', gap: 12 },
  skeleton: { width: PROJECT_CARD_WIDTH, height: PROJECT_CARD_HEIGHT, borderRadius: radius.card, borderCurve: 'continuous' },
  message: { padding: 16, gap: 12, borderRadius: radius.card, borderCurve: 'continuous' },
});
