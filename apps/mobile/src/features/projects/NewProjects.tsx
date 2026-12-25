import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RefreshError } from '@/features/estate/RefreshError';
import { Button } from '@/features/ui/Button';
import { ScreenState } from '@/features/ui/ScreenState';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { PROJECT_CARD_HEIGHT, PROJECT_CARD_WIDTH, ProjectCardView } from './ProjectCardView';
import { projectListParams } from './projectSearch';
import { useProjects } from './useProjects';

/** Page 2 runs Home's blue this far down behind the projects, then the page's own ground. */
const BLUE_DEPTH = 280;

/**
 * The newest building projects in a city ('' for all), in place of the featured
 * home while Home's Projects chip is on. "See all" opens the searchable list.
 */
export function NewProjects({ cityName, onPickCity }: { cityName: string; onPickCity: () => void }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const projects = useProjects(cityName, true);
  const where = cityName || 'your area';
  const items = projects.data?.items ?? [];
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
  const isEmpty = !projects.isPending && projects.data !== undefined && items.length === 0;
  const hasFailed = projects.isError && projects.data === undefined;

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
    if (isEmpty) {
      return (
        <ScreenState
          kind="empty"
          isOnColour
          title="No new projects yet"
          message={`New projects in ${where} show here as soon as they are listed.`}
          action={{ label: 'Choose another city', onPress: onPickCity }}
          // With nothing here there is no "See all", and the list is still the way to other cities.
          secondaryAction={{
            label: 'See all cities',
            onPress: () => router.push({ pathname: '/projects', params: projectListParams('') }),
          }}
        />
      );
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
    <View style={[styles.section, hasFailed && styles.afterCard]}>
      {/* The empty house is taller than the drawn blue, so the blue goes to its foot. */}
      <View style={[styles.blue, isEmpty && styles.whole, { backgroundColor: c.properties }]} />
      <View style={[styles.title, sides, items.length > 0 && styles.linked]}>
        <SectionTitle
          title={`New projects in ${where}`}
          action={
            items.length > 0
              ? {
                  accessibilityLabel: 'See all new projects',
                  onPress: () => router.push({ pathname: '/projects', params: projectListParams(cityName) }),
                }
              : undefined
          }
        />
      </View>
      {projects.isError && projects.data !== undefined ? (
        <View style={[styles.stale, sides]}>
          <RefreshError message={projects.error.message} onRetry={() => void projects.refetch()} />
        </View>
      ) : null}
      {content()}
    </View>
  );
}

const styles = StyleSheet.create({
  // A hair up, or a seam shows under the blue block above.
  section: { marginTop: -1, overflow: 'hidden' },
  blue: { position: 'absolute', top: 0, left: 0, right: 0, height: BLUE_DEPTH },
  whole: { height: undefined, bottom: 0 },
  // Blue under the white card, so its foot does not sit on the blue's edge.
  afterCard: { paddingBottom: 28 },
  stale: { paddingBottom: 14 },
  title: { paddingTop: 26, paddingBottom: 14 },
  // The link's 48 row is taller than the words, so it takes some of the space around it.
  linked: { paddingTop: 17, paddingBottom: 5 },
  row: { flexDirection: 'row', gap: 12 },
  skeleton: { width: PROJECT_CARD_WIDTH, height: PROJECT_CARD_HEIGHT, borderRadius: radius.card, borderCurve: 'continuous' },
  message: { padding: 16, gap: 12, borderRadius: radius.card, borderCurve: 'continuous' },
});
