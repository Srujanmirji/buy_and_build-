import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconRow } from '@/features/estate/IconRow';
import { NoteCard } from '@/features/estate/NoteCard';
import { RefreshError } from '@/features/estate/RefreshError';
import { ProjectCardView } from '@/features/projects/ProjectCardView';
import { STAGES, projectListParams } from '@/features/projects/projectSearch';
import { useBuilderPages } from '@/features/projects/useBuilders';
import { useProjects } from '@/features/projects/useProjects';
import { BudgetBars } from '@/features/ui/BudgetBars';
import { Button } from '@/features/ui/Button';
import { LoadFailed } from '@/features/ui/LoadFailed';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { Photo } from '@/features/ui/Photo';
import { PICTURES } from '@/features/ui/pictures';
import { ScreenState } from '@/features/ui/ScreenState';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { displayMaxScale, pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** Home shows the first few; the searchable list has them all. */
const SHOWN_PROJECTS = 4;
const SHOWN_BUILDERS = 3;

/** Home with its Projects chip on: how many there are, the newest, ways in by stage, and who builds them. */
export function HomeProjects({
  cityName,
  onPickCity,
}: {
  cityName: string;
  onPickCity: () => void;
}) {
  const insets = useSafeAreaInsets();
  const projects = useProjects(cityName, true);
  const where = cityName || 'your area';
  const openList = (stage?: string) =>
    router.push({ pathname: '/projects', params: { ...projectListParams(cityName), stage } });
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };

  if (projects.isPending) {
    return (
      <View style={[styles.first, sides]}>
        <LoadingSkeleton label="Loading projects" variant="full" count={2} />
      </View>
    );
  }
  if (projects.data === undefined) {
    return (
      <LoadFailed
        error={projects.error}
        title="Couldn’t load new projects"
        onRetry={() => void projects.refetch()}
      />
    );
  }
  const { items, total } = projects.data;
  if (items.length === 0) {
    return (
      <ScreenState
        kind="empty"
        icon="building"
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
    <View style={sides}>
      <View style={styles.first}>
        <CountBanner total={total} where={where} onPress={() => openList()} />
      </View>
      {projects.isError ? (
        <RefreshError message={projects.error.message} onRetry={() => void projects.refetch()} />
      ) : null}
      <View style={styles.section}>
        <SectionTitle
          title="Newest projects"
          action={{ accessibilityLabel: 'See all new projects', onPress: () => openList() }}
        />
        <View style={styles.cards}>
          {items.slice(0, SHOWN_PROJECTS).map((project) => (
            <ProjectCardView key={project.projectCode} project={project} isWide />
          ))}
        </View>
      </View>
      <View style={styles.section}>
        <SectionTitle title="When can you move in?" />
        <View style={styles.bars}>
          <BudgetBars
            bars={STAGES.filter(({ value }) => value !== '').map(({ value, label }) => ({
              label,
              onPress: () => openList(value),
            }))}
          />
        </View>
      </View>
      <Builders cityName={cityName} />
      <View style={styles.section}>
        <NoteCard
          icon="info"
          title="Before you pay a booking amount"
          message="Ask the builder for the RERA number and check it on the state’s RERA site."
        />
      </View>
    </View>
  );
}

function CountBanner({
  total,
  where,
  onPress,
}: {
  total: number;
  where: string;
  onPress: () => void;
}) {
  const c = useColors();
  return (
    <View style={[styles.banner, { backgroundColor: c.tint }]}>
      <View style={styles.bannerWords}>
        <Text style={[textStyles.noteStrong, { color: c.ink }]}>New projects</Text>
        <Text
          style={[textStyles.title, { color: c.ink }]}
          accessibilityRole="header"
          maxFontSizeMultiplier={displayMaxScale}
        >
          {total === 1 ? `1 project in ${where}` : `${total} to choose from in ${where}`}
        </Text>
        <View style={styles.bannerButton}>
          <Button
            label={total === 1 ? 'See it' : `See all ${total}`}
            accessibilityLabel="See all new projects"
            variant="dark"
            size="small"
            onPress={onPress}
          />
        </View>
      </View>
      <View style={styles.bannerPhoto}>
        <Photo source={PICTURES.apartment} />
      </View>
    </View>
  );
}

/** Builders with a live project here. An extra: while it loads, or if it fails, the page does without it. */
function Builders({ cityName }: { cityName: string }) {
  const builders = useBuilderPages({ q: '', city: cityName, isVerifiedOnly: false });
  const items = (builders.data?.items ?? []).slice(0, SHOWN_BUILDERS);
  if (items.length === 0) return null;
  return (
    <View style={styles.section}>
      <SectionTitle
        title={cityName ? `Builders in ${cityName}` : 'Builders'}
        action={{
          onPress: () =>
            router.push({ pathname: '/builders', params: { city: cityName || undefined } }),
        }}
      />
      <OverlapCard>
        {items.map(({ slug, name, establishedYear, projectCount }) => (
          <IconRow
            key={slug}
            letter={name.trim().charAt(0).toUpperCase()}
            title={name}
            note={[
              establishedYear ? `Since ${establishedYear}` : null,
              `${projectCount} ${projectCount === 1 ? 'project' : 'projects'}`,
            ]
              .filter(Boolean)
              .join(', ')}
            onPress={() => router.push(`/properties/builders/${slug}`)}
          />
        ))}
      </OverlapCard>
    </View>
  );
}

const styles = StyleSheet.create({
  first: { marginTop: 2 },
  section: { paddingTop: 20 },
  cards: { marginTop: 10, gap: 12 },
  bars: { marginTop: 10 },
  banner: {
    flexDirection: 'row',
    borderRadius: radius.card,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  bannerWords: { flex: 1.4, padding: 16, gap: 4 },
  bannerButton: { marginTop: 8, alignItems: 'flex-start' },
  bannerPhoto: { flex: 1 },
});
