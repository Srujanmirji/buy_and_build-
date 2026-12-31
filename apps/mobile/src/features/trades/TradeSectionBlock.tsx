import { StyleSheet, Text, View } from 'react-native';
import { allOf } from '@buybuild/contracts/trade-labels';
import { Chip } from '@/features/ui/Chip';
import { PICTURES } from '@/features/ui/pictures';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { groupTarget, type TradeGroup, type TradeSection } from './catalogue';
import { IconRow, RowsCard } from './IconRow';
import { PictureTiles } from './TradeTiles';

/** The group drawn open, with its kinds as chips. */
const OPEN = 'home-repairs';

interface BlockProps {
  section: TradeSection;
  /** Opens the trade page of one kind, or of a whole group by its address. */
  onOpen: (trade: string) => void;
  /** A group with several kinds to choose between. */
  onChoose: (group: TradeGroup) => void;
}

const kindsOfWork = (group: TradeGroup): string | undefined =>
  group.kinds.length > 1 ? `${group.kinds.length} kinds of work` : undefined;

/**
 * One section of All services. A section of single kinds is a row of chips;
 * otherwise its groups with a picture are tiles and the rest are rows.
 */
export function TradeSectionBlock({ section, onOpen, onChoose }: BlockProps) {
  const open = (group: TradeGroup) =>
    group.kinds.length > 1 ? onChoose(group) : onOpen(groupTarget(group));

  if (section.groups.every((group) => group.kinds.length === 1)) {
    return (
      <View style={styles.block}>
        <SectionTitle title={section.name} />
        <View style={styles.chips}>
          {section.groups.map((group) => (
            <Chip
              key={group.slug}
              label={group.name}
              isSelected={false}
              onPress={() => open(group)}
            />
          ))}
        </View>
      </View>
    );
  }

  const featured = section.groups.find((group) => group.slug === OPEN);
  const others = section.groups.filter((group) => group !== featured);
  const pictured = others.filter((group) => group.pictureName);
  const plain = others.filter((group) => !group.pictureName);

  return (
    <View style={styles.block}>
      <SectionTitle title={section.name} />
      {pictured.length > 0 ? (
        <PictureTiles
          tiles={pictured.map((group) => ({
            key: group.slug,
            label: group.name,
            photo: group.pictureName && PICTURES[group.pictureName],
            icon: group.icon,
            onPress: () => open(group),
            accessibilityLabel: [group.name, kindsOfWork(group)].filter(Boolean).join(', '),
          }))}
        />
      ) : null}
      {featured ? <Featured group={featured} onOpen={onOpen} /> : null}
      {plain.length > 0 ? (
        <RowsCard>
          {plain.map((group) => (
            <IconRow
              key={group.slug}
              icon={group.icon}
              title={group.name}
              subtitle={kindsOfWork(group)}
              onPress={() => open(group)}
            />
          ))}
        </RowsCard>
      ) : null}
    </View>
  );
}

function Featured({ group, onOpen }: { group: TradeGroup; onOpen: (trade: string) => void }) {
  const c = useColors();
  return (
    <View style={[styles.featured, { backgroundColor: c.page }]}>
      <View>
        <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
          {group.name}
        </Text>
        <Text style={[textStyles.note, { color: c.muted }]}>{kindsOfWork(group)}</Text>
      </View>
      <View style={styles.chips}>
        {group.kinds.map((kind) => (
          <Chip
            key={kind.slug}
            label={kind.label}
            isSelected={false}
            onPress={() => onOpen(kind.slug)}
          />
        ))}
        <Chip
          label={allOf(group.name)}
          isSelected={false}
          onPress={() => onOpen(groupTarget(group))}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { marginTop: 20, gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  featured: { gap: 12, padding: 14, borderRadius: radius.card, borderCurve: 'continuous' },
});
