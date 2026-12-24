import { StyleSheet, Text, View } from 'react-native';
import type { ProjectCard } from '@buybuild/contracts/types';
import { formatPropertyPrice } from '@buybuild/utils/formatters';
import { OPENS_IN_BROWSER, openSitePage } from '@/features/account/legalLinks';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { MediaRow } from '@/features/ui/MediaRow';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { TextLink } from '@/features/ui/TextLink';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { openProjectOnSite } from './projectLink';
import { useProjects } from './useProjects';

/** The newest building projects in a city ('' for all). The app has no project search yet, so Home's Projects link opens this. */
export function NewProjects({ cityName }: { cityName: string }) {
  const c = useColors();
  const projects = useProjects(cityName, true);
  const where = cityName || 'your area';
  const items = projects.data?.items ?? [];

  return (
    <View style={styles.section}>
      <SectionTitle title={`New projects in ${where}`} />
      {projects.isPending ? (
        <LoadingSkeleton label="Loading projects" variant="row" count={2} />
      ) : projects.data === undefined ? (
        <View accessibilityRole="alert">
          <Text style={[textStyles.body, { color: c.inkSoft }]}>Couldn’t load new projects.</Text>
          <TextLink label="Try again" variant="strong" onPress={() => void projects.refetch()} />
        </View>
      ) : items.length === 0 ? (
        <Text style={[textStyles.body, { color: c.inkSoft }]}>{`No new projects in ${where} yet.`}</Text>
      ) : (
        items.map((project) => <ProjectRow key={project.projectCode} project={project} />)
      )}
    </View>
  );
}

const CONSTRUCTION: Record<string, string> = {
  ready: 'Ready to move',
  under_construction: 'Under construction',
};

/** "₹45 L – 1.2 Cr", one end if that is all the builder gave, else a plain word. */
function priceRange(from?: number | null, to?: number | null): string {
  if (from != null && to != null && to !== from) return `${formatPropertyPrice(from)} – ${formatPropertyPrice(to)}`;
  const one = from ?? to;
  return one != null ? formatPropertyPrice(one) : 'Price on request';
}

/** Opens the project's page on the website: the app has no project screen (DESIGN.md). */
function ProjectRow({ project }: { project: ProjectCard }) {
  const bhk = project.bedrooms.length > 0 ? `${project.bedrooms.join(', ')} BHK` : null;
  const place = [project.localityPublic, project.city].filter((part) => part.trim() !== '').join(', ');
  const price = priceRange(project.pricePaiseFrom, project.pricePaiseTo);
  const facts = [bhk, CONSTRUCTION[project.constructionStatus], place].filter(Boolean).join(' · ');
  const rera = project.isReraVerified ? 'RERA registered' : undefined;

  return (
    <MediaRow
      photo={imageUri(project.coverImageUrl, API_BASE_URL)}
      title={project.name}
      line={price}
      detail={facts}
      caption={rera}
      onPress={() => openProjectOnSite(project.projectCode, openSitePage)}
      accessibilityLabel={`Open ${project.name} on the website, ${[price, facts, rera].filter(Boolean).join(', ')}`}
      accessibilityHint={OPENS_IN_BROWSER}
    />
  );
}

const styles = StyleSheet.create({
  section: { gap: 24 },
});
