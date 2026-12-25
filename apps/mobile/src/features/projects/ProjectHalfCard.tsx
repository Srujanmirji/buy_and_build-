import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ProjectCard } from '@buybuild/contracts/types';
import { Photo } from '@/features/ui/Photo';
import { PhotoLabel } from '@/features/ui/PhotoLabel';
import { API_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { projectPath } from './projectLink';
import { projectWords } from './projectWords';

const PHOTO_HEIGHT = 148 * scale;

/** A project in half a row: its photo, with the words under it. */
export function ProjectHalfCard({ project }: { project: ProjectCard }) {
  const c = useColors();
  const photo = imageUri(project.coverImageUrl, API_BASE_URL);
  const { price, facts, place, builder, possession } = projectWords(project);
  const rera = project.isReraVerified ? 'RERA registered' : null;

  return (
    <Pressable
      onPress={() => router.push(projectPath(project.projectCode))}
      accessibilityRole="button"
      accessibilityLabel={[project.name, price, facts, place, builder, possession, rera]
        .filter(Boolean)
        .join(', ')}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: c.page, borderColor: c.line },
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.photo, { backgroundColor: c.propertiesPale }]}>
        <Photo
          source={photo}
          fallbackIcon="floors"
          iconSize={40}
          emptyLabel="No photo yet"
          emptyColor={c.propertiesPale}
        />
        {rera ? (
          <View
            style={styles.rera}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <PhotoLabel label={rera} />
          </View>
        ) : null}
      </View>
      <View style={styles.words}>
        <Text style={[textStyles.price, { color: c.ink }]}>{price}</Text>
        <Text style={[textStyles.noteStrong, { color: c.ink }]}>{project.name}</Text>
        {facts ? <Text style={[textStyles.caption, { color: c.ink }]}>{facts}</Text> : null}
        <Text style={[textStyles.caption, { color: c.muted }]}>{place}</Text>
        <View style={styles.foot}>
          <Text style={[textStyles.caption, { color: c.muted }]}>{builder}</Text>
          {possession ? (
            <Text style={[textStyles.caption, { color: c.muted }]}>{possession}</Text>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    borderWidth: 1,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  photo: { height: PHOTO_HEIGHT },
  rera: { position: 'absolute', top: 8, left: 8, right: 8, alignItems: 'flex-start' },
  words: { flexGrow: 1, padding: 12, gap: 2 },
  // Level with its neighbour's when the words above are shorter.
  foot: { marginTop: 'auto', paddingTop: 10 },
  pressed: { opacity: 0.75 },
});
