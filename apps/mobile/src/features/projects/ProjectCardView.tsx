import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { ProjectCard } from '@buybuild/contracts/types';
import { Photo } from '@/features/ui/Photo';
import { PhotoLabel } from '@/features/ui/PhotoLabel';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { minTouch, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { projectPath } from './projectLink';
import { projectWords } from './projectWords';

const PHOTO_HEIGHT = 178 * scale;

/** One project on a white card: its photo with the stage it is at, then its words. It fills the list's width. */
export function ProjectCardView({ project }: { project: ProjectCard; isWide?: boolean }) {
  const c = useColors();
  const { fontScale } = useWindowDimensions();
  const { price, facts, place, builder, possession, stage } = projectWords(project);
  const rera = project.isReraVerified ? 'RERA registered' : null;

  return (
    <Pressable
      onPress={() => router.push(projectPath(project.projectCode))}
      accessibilityRole="button"
      accessibilityLabel={[project.name, price, facts, place, builder, possession, rera].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.card, { backgroundColor: c.page }, pressed && styles.pressed]}
    >
      <View style={styles.photo}>
        <Photo
          source={imageUri(project.coverImageUrl, API_BASE_URL)}
          fallbackIcon="floors"
          iconSize={44}
          emptyLabel="No photo yet"
          emptyColor={c.tint}
          // Larger words, left in the middle, would reach under the stage.
          emptyTop={fontScale > 1 ? 16 : undefined}
        />
        <View style={styles.stage}>
          <PhotoLabel label={possession ?? stage} />
        </View>
      </View>
      <View style={styles.foot}>
        <View style={styles.words}>
          <Text style={[textStyles.heading, { color: c.ink }]}>{project.name}</Text>
          <Text style={[textStyles.note, { color: c.muted }]}>{builder}</Text>
          <Text style={[textStyles.price, styles.price, { color: c.ink }]}>{price}</Text>
          {facts ? <Text style={[textStyles.body, { color: c.ink }]}>{facts}</Text> : null}
          <Text style={[textStyles.note, { color: c.muted }]}>{[place, rera].filter(Boolean).join('. ')}</Text>
        </View>
        <View style={[styles.see, { backgroundColor: c.tint }]}>
          <Text style={[textStyles.buttonSmall, { color: c.ink }]}>See</Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { padding: 8, borderRadius: radius.card, borderCurve: 'continuous' },
  photo: { height: PHOTO_HEIGHT, borderRadius: radius.control, borderCurve: 'continuous', overflow: 'hidden' },
  stage: { position: 'absolute', left: 10, right: 10, bottom: 10, alignItems: 'flex-start' },
  foot: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, padding: 6, paddingTop: 10 },
  words: { flexGrow: 1, flexShrink: 1, flexBasis: 200, gap: 1 },
  price: { marginTop: 4 },
  see: { minHeight: minTouch - 4, paddingHorizontal: 18, justifyContent: 'center', borderRadius: radius.pill },
  pressed: { opacity: 0.8 },
});
