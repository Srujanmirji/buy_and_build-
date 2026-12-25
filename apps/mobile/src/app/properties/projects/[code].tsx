import { Stack, router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { ProjectDetail } from '@/features/projects/ProjectDetail';
import { useProject } from '@/features/projects/useProjects';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { ApiError } from '@/lib/api';
import { pageEdge } from '@/lib/theme';
import { useBottomInset } from '@/lib/useBottomInset';
import { useColors } from '@/lib/useColors';

const PAGE_END = 24;

/** One new project's page, or why there is none: still loading, not listed, or not reached. */
export default function ProjectPage() {
  const c = useColors();
  const bottomInset = useBottomInset();
  const { code } = useLocalSearchParams<{ code: string }>();
  const project = useProject(code ?? '');
  const isNotFound = project.error instanceof ApiError && project.error.status === 404;

  return (
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      {/* The photo runs under the status bar, and every state draws its own Back. */}
      <Stack.Screen options={{ headerShown: false }} />
      {project.data && !isNotFound ? (
        // Keyed, so a number revealed for one project can never stand on another's page.
        <ProjectDetail key={project.data.projectCode} project={project.data} />
      ) : (
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={[styles.state, { paddingBottom: PAGE_END + bottomInset }]}
        >
          <ScreenHeader leading="back" />
          {project.isPending ? (
            <View style={styles.loading}>
              <LoadingSkeleton label="Loading the project" variant="full" count={2} />
            </View>
          ) : isNotFound ? (
            <ScreenState
              kind="empty"
              icon="floors"
              title="This project is not listed"
              message={project.error?.message ?? ''}
              action={{
                label: 'See all projects',
                onPress: () => router.dismissTo('/projects', { withAnchor: true }),
              }}
            />
          ) : (
            <ScreenState
              kind="error"
              title="Couldn’t load this project"
              message={project.error?.message ?? 'Check your connection, then try again.'}
              action={{ label: 'Try again', onPress: () => void project.refetch() }}
            />
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  state: { flexGrow: 1 },
  loading: { paddingHorizontal: pageEdge },
});
