import { Stack, router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { ProjectDetail } from '@/features/projects/ProjectDetail';
import { useProject } from '@/features/projects/useProjects';
import { LoadFailed } from '@/features/ui/LoadFailed';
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
    <View style={[styles.screen, { backgroundColor: c.surface }]}>
      {/* The photo runs under the status bar, and every state draws its own Back. */}
      <Stack.Screen options={{ headerShown: false }} />
      {project.data && !isNotFound ? (
        // Keyed, so a number revealed for one project can never stand on another's page.
        <ProjectDetail key={project.data.projectCode} project={project.data} now={new Date()} />
      ) : (
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={[styles.state, { paddingBottom: PAGE_END + bottomInset }]}
        >
          <ScreenHeader leading="back" title="Project" />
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
          ) : project.error ? (
            <LoadFailed
              error={project.error}
              title="Couldn’t load this project"
              onRetry={() => void project.refetch()}
            />
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  state: { flexGrow: 1 },
  loading: { paddingTop: 14, paddingHorizontal: pageEdge },
});
