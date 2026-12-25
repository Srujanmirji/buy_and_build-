import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ProjectCard } from '@buybuild/contracts/types';
import { OPENS_IN_BROWSER, openSitePage } from '@/features/account/legalLinks';
import { Icon } from '@/features/ui/Icon';
import { Photo } from '@/features/ui/Photo';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { openProjectOnSite } from './projectLink';
import { projectWords } from './projectWords';

export const PROJECT_CARD_WIDTH = 316 * scale;
export const PROJECT_CARD_HEIGHT = 420 * scale;

/** One project. Opens its page on the website: the app has no project screen (DESIGN.md). */
export function ProjectCardView({ project }: { project: ProjectCard }) {
  const c = useColors();
  const photo = imageUri(project.coverImageUrl, API_BASE_URL);
  const { price, facts, place } = projectWords(project);
  const rera = project.isReraVerified ? 'RERA registered' : null;

  return (
    <Pressable
      onPress={() => openProjectOnSite(project.projectCode, openSitePage)}
      accessibilityRole="link"
      accessibilityLabel={[`Open ${project.name} on the website`, price, facts, place, rera].filter(Boolean).join(', ')}
      accessibilityHint={OPENS_IN_BROWSER}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      {/* Page 2's no-photo card is pale blue with a building, not the grey box. */}
      {photo ? (
        <Photo source={photo} fallbackIcon="floors" iconSize={72} />
      ) : (
        <View style={[styles.pale, { backgroundColor: c.propertiesPale }]}>
          <Icon name="floors" size={72} color={c.ink} />
        </View>
      )}
      {rera ? (
        <View style={[styles.rera, { backgroundColor: c.overPhoto }]}>
          <Icon name="check" size={18} color={c.ink} />
          <Text style={[textStyles.noteStrong, styles.shrink, { color: c.ink }]}>{rera}</Text>
        </View>
      ) : null}
      <View style={[styles.plate, { backgroundColor: c.overPhoto }]}>
        <Text style={[textStyles.titleSmall, { color: c.ink }]}>{price}</Text>
        <Text style={[textStyles.rowTitle, { color: c.ink }]}>{project.name}</Text>
        {facts ? <Text style={[textStyles.bodySmall, { color: c.ink }]}>{facts}</Text> : null}
        <Text style={[textStyles.note, { color: c.muted }]}>{place}</Text>
        <View style={[styles.browser, { borderColor: c.line }]}>
          {/* Page 2's words on both phones; the hint names Safari on iPhone. */}
          <Text style={[textStyles.noteStrong, styles.shrink, { color: c.ink }]}>Opens in your browser</Text>
          <Icon name="external" size={20} color={c.ink} />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    width: PROJECT_CARD_WIDTH,
    minHeight: PROJECT_CARD_HEIGHT,
    justifyContent: 'space-between',
    padding: 10,
    gap: 10,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  pale: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', paddingTop: 84 },
  rera: {
    alignSelf: 'flex-start',
    minHeight: 32,
    paddingLeft: 8,
    paddingRight: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: radius.badge,
    borderCurve: 'continuous',
  },
  // Stays on the floor when there is no RERA label above it.
  plate: { marginTop: 'auto', paddingHorizontal: 16, paddingVertical: 14, borderRadius: radius.tile, borderCurve: 'continuous' },
  browser: { marginTop: 10, paddingTop: 10, borderTopWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  shrink: { flexShrink: 1 },
  pressed: { opacity: 0.75 },
});
