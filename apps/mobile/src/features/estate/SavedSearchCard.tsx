import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { Icon, type IconName } from '@/features/ui/Icon';
import { Photo } from '@/features/ui/Photo';
import { isPictureName, PICTURE_ICONS, PICTURES } from '@/features/ui/pictures';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { SearchCardWords } from './savedCards';

export interface SavedSearchCardProps {
  /** `large`: the first one. `half`: one of two up. `row`: one left over, picture at the side. */
  shape: 'large' | 'half' | 'row';
  words: SearchCardWords;
  onOpen: () => void;
  onRemove: () => void;
  isRemoving: boolean;
}

/** One saved search: a picture of the kind of place, what it looks for, a button to run it and a cross to stop saving. */
export function SavedSearchCard({ shape, words, onOpen, onRemove, isRemoving }: SavedSearchCardProps) {
  const c = useColors();
  const isRow = shape === 'row';
  const openButton = (
    <Button
      label={words.openLabel}
      variant={shape === 'large' ? 'secondary' : 'quiet'}
      accessibilityLabel={`${words.openLabel}: ${words.spoken}`}
      onPress={onOpen}
    />
  );

  return (
    <View style={[styles.card, isRow && styles.rowCard, shape === 'half' && styles.fill, { backgroundColor: c.page, borderColor: c.line }]}>
      <Picture shape={shape} words={words} />
      {shape === 'large' ? (
        <View style={styles.largeBody}>
          <Text style={[textStyles.titleSmall, { color: c.ink }]} accessibilityRole="header">
            {words.heading}
          </Text>
          {words.details ? <Text style={[textStyles.body, styles.details, { color: c.muted }]}>{words.details}</Text> : null}
          <View style={styles.largeFoot}>
            {words.budget ? <Text style={[textStyles.titleSmall, styles.budget, { color: c.ink }]}>{words.budget}</Text> : null}
            <View style={styles.largeButton}>{openButton}</View>
          </View>
        </View>
      ) : (
        <View style={[styles.body, isRow && styles.rowBody]}>
          <Text style={[textStyles.heading, isRow && styles.besideCross, { color: c.ink }]} accessibilityRole="header">
            {words.stacked}
          </Text>
          {words.details ? <Text style={[textStyles.note, styles.details, { color: c.muted }]}>{words.details}</Text> : null}
          {words.budget ? <Text style={[textStyles.rowTitle, styles.details, { color: c.ink }]}>{words.budget}</Text> : null}
          <View style={isRow ? styles.rowButton : styles.halfButton}>{openButton}</View>
        </View>
      )}
      <View style={styles.cross}>
        <RoundIconButton
          icon="close"
          variant={isRow ? 'plain' : 'onPhoto'}
          label={`Stop saving ${words.spoken}`}
          isDisabled={isRemoving}
          onPress={onRemove}
        />
      </View>
    </View>
  );
}

/** The kind of home searched for, or an icon on the blue tint when there is no picture of it. */
function Picture({ shape, words }: Pick<SavedSearchCardProps, 'shape' | 'words'>) {
  const c = useColors();
  // An independent house has no picture of its own; the timber house stands for it, as drawn.
  const type = words.propertyType === 'independent_house' ? 'villa' : words.propertyType;
  const kind = type && isPictureName(type) ? type : null;
  const source = kind ? PICTURES[kind] : null;
  const fallback: IconName = kind ? PICTURE_ICONS[kind] : words.kind === 'For sale' ? 'tag' : 'key';
  const frame = { large: styles.largePicture, half: styles.halfPicture, row: styles.rowPicture }[shape];

  return (
    <View style={[frame, styles.picture, { backgroundColor: c.propertiesPale }]}>
      {source === null ? (
        // Left of centre on the narrow card, clear of the cross.
        <View style={shape === 'half' && styles.besideCross}>
          <Icon name={fallback} size={52} color={c.ink} />
        </View>
      ) : (
        <Photo source={source} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden', borderWidth: 1, borderRadius: radius.card, borderCurve: 'continuous' },
  rowCard: { flexDirection: 'row' },
  fill: { flex: 1 },
  picture: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  largePicture: { height: 196 },
  halfPicture: { height: 124 },
  rowPicture: { width: 128 },
  largeBody: { paddingHorizontal: 18, paddingTop: 16, paddingBottom: 18 },
  largeFoot: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16, marginTop: 10 },
  budget: { flexShrink: 1 },
  largeButton: { minWidth: 140, marginLeft: 'auto' },
  body: { flexGrow: 1, padding: 14 },
  rowBody: { flex: 1, padding: 16 },
  details: { marginTop: 4 },
  halfButton: { marginTop: 'auto', paddingTop: 14 },
  rowButton: { marginTop: 12 },
  besideCross: { marginRight: 48 },
  cross: { position: 'absolute', top: 8, right: 8 },
});
