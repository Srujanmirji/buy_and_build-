import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { ProjectCard } from '@buybuild/contracts/types';
import { formatPropertyPrice } from '@buybuild/utils/formatters';
import { SMALL_CARD_WIDTH } from '@/features/estate/ListingSmallCard';
import { OPENS_IN_BROWSER, openSitePage } from '@/features/account/legalLinks';
import { Icon } from '@/features/ui/Icon';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
import { openProjectOnSite } from './projectLink';

const PHOTO_HEIGHT = 150;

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

/**
 * A new project in Home's carousel (screen 4, new project variant): price
 * range, BHK mix, construction status and place, plus RERA when the team
 * has checked it.
 *
 * A tap opens the project's page on the website: the app has no project
 * screen yet (DESIGN.md).
 */
export function ProjectSmallCard({ project }: { project: ProjectCard }) {
  const c = useColors();
  const uri = imageUri(project.coverImageUrl, API_BASE_URL);
  const bhk = project.bedrooms.length > 0 ? `${project.bedrooms.join(', ')} BHK` : null;
  const status = CONSTRUCTION[project.constructionStatus] ?? null;
  const facts = [bhk, status].filter(Boolean).join(' · ');
  const place = [project.localityPublic, project.city].filter((part) => part.trim() !== '').join(', ');
  const price = priceRange(project.pricePaiseFrom, project.pricePaiseTo);

  const spoken = [price, facts, place, project.isReraVerified ? 'RERA registered' : null].filter(Boolean).join(', ');

  return (
    <Pressable
      onPress={() => openProjectOnSite(project.projectCode, openSitePage)}
      accessibilityRole="button"
      accessibilityLabel={`Open ${project.name} on the website, ${spoken}`}
      accessibilityHint={OPENS_IN_BROWSER}
      style={styles.card}
    >
      <View>
        {uri ? (
          <Image source={{ uri }} style={styles.photo} resizeMode="cover" />
        ) : (
          <View style={[styles.photo, styles.noPhoto, { backgroundColor: c.surfaceDim }]}>
            <Icon name="building" size={28} color={c.muted} />
          </View>
        )}
        {project.isReraVerified ? (
          <View style={[styles.badge, { backgroundColor: c.successPale }]}>
            <Icon name="check" size={12} color={c.success} />
            <Text style={[textStyles.caption, { color: c.success }]}>RERA registered</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.words}>
        <Text style={[textStyles.section, { color: c.ink }]}>{price}</Text>
        <Text style={[textStyles.headline, { color: c.ink }]}>{project.name}</Text>
        {facts ? <Text style={[textStyles.footnote, { color: c.ink }]}>{facts}</Text> : null}
        {place ? <Text style={[textStyles.footnote, { color: c.muted }]}>{place}</Text> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { width: SMALL_CARD_WIDTH, gap: 8 },
  photo: { width: '100%', height: PHOTO_HEIGHT, borderRadius: radius.card, borderCurve: 'continuous' },
  noPhoto: { alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    left: 10,
    top: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  words: { gap: 2 },
});
