import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { Icon, type IconName } from '@/features/ui/Icon';
import { Photo } from '@/features/ui/Photo';
import { isPictureName, PICTURE_ICONS, PICTURES } from '@/features/ui/pictures';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { SearchCardWords } from './savedCards';

export interface SavedSearchCardProps {
  words: SearchCardWords;
  onOpen: () => void;
  onRemove: () => void;
  isRemoving: boolean;
}

/** One saved search: a small picture of the kind of place, what it looks for, and buttons to run it or stop saving it. */
export function SavedSearchCard({ words, onOpen, onRemove, isRemoving }: SavedSearchCardProps) {
  const c = useColors();
  const line = [words.details, words.budget].filter(Boolean).join(', ');
  return (
    <View style={[styles.card, { backgroundColor: c.page }]}>
      <View style={styles.top}>
        <Picture words={words} />
        <View style={styles.words}>
          <Text style={[textStyles.rowTitle, { color: c.ink }]} accessibilityRole="header">
            {words.heading}
          </Text>
          {line ? <Text style={[textStyles.note, { color: c.muted }]}>{line}</Text> : null}
        </View>
      </View>
      <View style={styles.buttons}>
        <View style={styles.button}>
          <Button
            label="Open"
            variant="soft"
            size="small"
            isStretched
            accessibilityLabel={`Open: ${words.spoken}`}
            onPress={onOpen}
          />
        </View>
        <View style={styles.button}>
          <Button
            label="Remove"
            variant="secondary"
            size="small"
            isStretched
            accessibilityLabel={`Stop saving ${words.spoken}`}
            disabled={isRemoving}
            onPress={onRemove}
          />
        </View>
      </View>
    </View>
  );
}

/** The kind of home searched for, or an icon on the tint when there is no picture of it. */
function Picture({ words }: Pick<SavedSearchCardProps, 'words'>) {
  const c = useColors();
  // An independent house has no picture of its own; the timber house stands for it.
  const type = words.propertyType === 'independent_house' ? 'villa' : words.propertyType;
  const kind = type && isPictureName(type) ? type : null;
  const source = kind ? PICTURES[kind] : null;
  const fallback: IconName = kind ? PICTURE_ICONS[kind] : words.kind === 'For sale' ? 'tag' : 'key';

  return (
    <View style={[styles.picture, { backgroundColor: c.tint }]}>
      {source === null ? (
        <Icon name={fallback} size={30} color={c.accent} />
      ) : (
        <Photo source={source} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 14, gap: 12, borderRadius: radius.card, borderCurve: 'continuous' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  words: { flex: 1, gap: 2 },
  picture: {
    width: 64,
    height: 64,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { flexGrow: 1, flexBasis: 120 },
});
