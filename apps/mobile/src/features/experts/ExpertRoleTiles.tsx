import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { Photo } from '@/features/ui/Photo';
import { PhotoLabel } from '@/features/ui/PhotoLabel';
import { PICTURES } from '@/features/ui/pictures';
import { radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { EXPERT_ROLES, type ExpertRole } from './expertRoles';

/** Three photo tiles and four chips, as drawn; the rest open below. */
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
  const [lead, ...others] = WITH_PHOTO;
  const tile = (role: ExpertRole) => (
    <PictureTile
      key={role.id}
      role={role}
      isSelected={role.id === selected}
      onPress={() => onSelect(role.id === selected ? '' : role.id)}
    />
  );

  return (
    <View style={styles.all}>
      <View style={styles.columns}>
        <View style={styles.column}>{lead ? tile(lead) : null}</View>
        <View style={styles.column}>{others.map(tile)}</View>
      </View>
      <View style={styles.chips}>
        {(isAll ? CHIPS : CHIPS.slice(0, DRAWN_CHIPS)).map((role) => (
          <RoleChip
            key={role.id}
            role={role}
            isSelected={role.id === selected}
            onPress={() => onSelect(role.id === selected ? '' : role.id)}
          />
        ))}
      </View>
      {isAll ? null : (
        <Button
          label={`View all ${EXPERT_ROLES.length} expert types`}
          variant="quiet"
          isExpanded={false}
          onPress={() => setOpened(true)}
        />
      )}
    </View>
  );
}

interface TileProps {
  role: ExpertRole;
  isSelected: boolean;
  onPress: () => void;
}

function PictureTile({ role, isSelected, onPress }: TileProps) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={role.label}
      accessibilityState={{ selected: isSelected }}
      style={({ pressed }) => [
        styles.picture,
        isSelected && [styles.chosen, { borderColor: c.ink }],
        pressed && styles.pressed,
      ]}
    >
      <Photo source={role.picture ? PICTURES[role.picture] : null} fallbackIcon={role.icon} />
      <View style={styles.plate}>
        <PhotoLabel label={role.label} />
      </View>
      {isSelected ? (
        <View style={[styles.tick, { backgroundColor: c.ink }]}>
          <Icon name="check" size={18} color={c.onInk} />
        </View>
      ) : null}
    </Pressable>
  );
}

function RoleChip({ role, isSelected, onPress }: TileProps) {
  const c = useColors();
  const words = isSelected ? c.onInk : c.ink;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={role.label}
      accessibilityState={{ selected: isSelected }}
      style={({ pressed }) => [
        styles.chip,
        { backgroundColor: isSelected ? c.ink : c.servicesPale },
        pressed && styles.pressed,
      ]}
    >
      <Icon name={role.icon} size={22} color={words} />
      <Text style={[textStyles.labelSmall, styles.chipWords, { color: words }]}>{role.label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  all: { gap: 10 },
  columns: { flexDirection: 'row', gap: 10 },
  column: { flex: 1, gap: 10 },
  picture: {
    flexGrow: 1,
    minHeight: 116 * scale,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  chosen: { borderWidth: 3 },
  plate: { padding: 8 },
  tick: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  chip: {
    flexGrow: 1,
    flexBasis: '45%',
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.tile,
    borderCurve: 'continuous',
  },
  chipWords: { flex: 1 },
  pressed: { opacity: 0.75 },
});
