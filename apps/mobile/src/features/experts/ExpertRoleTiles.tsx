import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { PictureTiles } from '@/features/trades/TradeTiles';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import { PICTURES } from '@/features/ui/pictures';
import { EXPERT_ROLES } from './expertRoles';

/** Three with a photo and four chips; the rest open below. */
const WITH_PHOTO = EXPERT_ROLES.filter((role) => role.picture);
const CHIPS = EXPERT_ROLES.filter((role) => !role.picture);
const DRAWN_CHIPS = 4;

interface ExpertRoleTilesProps {
  /** The chosen role's id, or ''. */
  selected: string;
  /** Tapping the chosen one again gives ''. */
  onSelect: (id: string) => void;
}

/** "What do you need help with?" */
export function ExpertRoleTiles({ selected, onSelect }: ExpertRoleTilesProps) {
  // A link to a kind kept behind "View all" must show it chosen.
  const [isOpened, setOpened] = useState(false);
  const isAll = isOpened || CHIPS.slice(DRAWN_CHIPS).some((role) => role.id === selected);
  const press = (id: string) => onSelect(id === selected ? '' : id);

  return (
    <View style={styles.all}>
      <PictureTiles
        tiles={WITH_PHOTO.map((role) => ({
          key: role.id,
          label: role.label,
          photo: role.picture ? PICTURES[role.picture] : null,
          icon: role.icon,
          isSelected: role.id === selected,
          onPress: () => press(role.id),
        }))}
      />
      <View style={styles.chips}>
        {(isAll ? CHIPS : CHIPS.slice(0, DRAWN_CHIPS)).map((role) => (
          <Chip
            key={role.id}
            label={role.label}
            isSelected={role.id === selected}
            onPress={() => press(role.id)}
          />
        ))}
      </View>
      {isAll ? null : (
        <Button
          label={`View all ${EXPERT_ROLES.length} expert types`}
          variant="secondary"
          size="small"
          isStretched
          isExpanded={false}
          onPress={() => setOpened(true)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  all: { gap: 14 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
