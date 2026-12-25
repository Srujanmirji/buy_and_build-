import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Chip } from '@/features/ui/Chip';
import { CutOut } from '@/features/ui/CutOut';
import { Icon } from '@/features/ui/Icon';
import { Photo } from '@/features/ui/Photo';
import { PICTURES } from '@/features/ui/pictures';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { groupTarget, type TradeGroup, type TradeSection } from './catalogue';
import { tradeCrop } from './tradePhotos';
import { TRADES } from './tradeList';

/** The group page 2 draws open, with its kinds as chips. */
const OPEN = 'home-repairs';

interface BlockProps {
  section: TradeSection;
  /** Opens the trade page of one kind, or of a whole group by its address. */
  onOpen: (trade: string) => void;
  /** A group with several kinds to choose between. */
  onChoose: (group: TradeGroup) => void;
}

const kindsOfWork = (group: TradeGroup): string | null =>
  group.kinds.length > 1 ? `${group.kinds.length} kinds of work` : null;

/**
 * One section of All trades. A section of single kinds is a row of chips;
 * otherwise its groups are tiles, pictures first.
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
  // Architects, the one trade of the twelve outside the website's groups, has a row of its own.
  const own = section.groups.filter((group) => TRADES.some((trade) => trade.code === group.slug));
  const tiles = section.groups
    .filter((group) => group !== featured && !own.includes(group))
    .sort(
      (a, b) => Number(!a.pictureName) - Number(!b.pictureName) || b.kinds.length - a.kinds.length,
    );
  const [tall, ...short] = tiles;
  // Three pictures are drawn as one tall beside two.
  const isMosaic = tiles.length === 3 && tiles.every((group) => group.pictureName);

  return (
    <View style={styles.block}>
      <SectionTitle title={section.name} />
      {isMosaic && tall ? (
        <View style={styles.mosaic}>
          <View style={styles.column}>
            <Tile group={tall} onPress={() => open(tall)} />
          </View>
          <View style={styles.column}>
            {short.map((group) => (
              <Tile key={group.slug} group={group} onPress={() => open(group)} />
            ))}
          </View>
        </View>
      ) : (
        <View style={styles.grid}>
          {tiles.map((group) => (
            <View key={group.slug} style={styles.cell}>
              <Tile group={group} onPress={() => open(group)} />
            </View>
          ))}
        </View>
      )}
      {featured ? <Featured group={featured} onOpen={onOpen} /> : null}
      {own.map((group) => (
        <Wide key={group.slug} group={group} onPress={() => open(group)} />
      ))}
    </View>
  );
}

/** A group's picture with its name on a plate, or its icon on the pale green where there is no picture. */
function Tile({ group, onPress }: { group: TradeGroup; onPress: () => void }) {
  const c = useColors();
  const count = kindsOfWork(group);
  const photo = group.pictureName ? PICTURES[group.pictureName] : null;
  const words = (
    <>
      <Text style={[textStyles.labelSmall, { color: c.ink }]}>{group.name}</Text>
      {count ? (
        <Text style={[textStyles.caption, { color: photo ? c.muted : c.ink }]}>{count}</Text>
      ) : null}
    </>
  );
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={count ? `${group.name}, ${count}` : group.name}
      style={({ pressed }) => [
        styles.tile,
        !photo && { backgroundColor: c.servicesPale },
        pressed && styles.pressed,
      ]}
    >
      {photo ? (
        <>
          <Photo source={photo} crop={tradeCrop(photo)} />
          <View style={styles.room} />
          <View style={[styles.plate, { backgroundColor: c.overPhoto }]}>{words}</View>
        </>
      ) : (
        <View style={styles.plain}>
          <Icon name={group.icon} size={28} color={c.ink} />
          <View>{words}</View>
        </View>
      )}
    </Pressable>
  );
}

function Featured({ group, onOpen }: { group: TradeGroup; onOpen: (trade: string) => void }) {
  const c = useColors();
  const photo = group.pictureName ? PICTURES[group.pictureName] : null;
  return (
    <View style={[styles.featured, { backgroundColor: c.services }]}>
      <View style={styles.featuredTop}>
        <View style={styles.words}>
          <Text style={[textStyles.titleSmall, { color: c.ink }]} accessibilityRole="header">
            {group.name}
          </Text>
          <Text style={[textStyles.note, { color: c.ink }]}>{kindsOfWork(group)}</Text>
        </View>
        {photo ? (
          <View style={styles.thumb}>
            <Photo source={photo} crop={tradeCrop(photo)} />
          </View>
        ) : null}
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
          label={`All ${group.name.toLowerCase()}`}
          isSelected={false}
          onPress={() => onOpen(groupTarget(group))}
        />
      </View>
    </View>
  );
}

function Wide({ group, onPress }: { group: TradeGroup; onPress: () => void }) {
  const c = useColors();
  const { fontScale } = useWindowDimensions();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={group.name}
      style={({ pressed }) => [
        styles.wide,
        { backgroundColor: c.servicesPale },
        pressed && styles.pressed,
      ]}
    >
      <Text style={[textStyles.heading, styles.words, { color: c.ink }]}>{group.name}</Text>
      {/* Large text needs the whole row. */}
      {fontScale <= 1.3 ? <CutOut name="engineerCut" height={104 * scale} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  block: { marginTop: 32, gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cell: { flexGrow: 1, flexBasis: '47%' },
  mosaic: { flexDirection: 'row', gap: 10 },
  column: { flex: 1, gap: 10 },
  // Fills its cell, so tiles beside each other stay level, and grows with its words.
  tile: {
    flexGrow: 1,
    minHeight: 152 * scale,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  room: { flexGrow: 1, minHeight: 72 },
  plate: {
    margin: 8,
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.segment,
    borderCurve: 'continuous',
  },
  plain: { flexGrow: 1, justifyContent: 'space-between', gap: 16, padding: 14 },
  featured: { gap: 14, padding: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  featuredTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  words: { flex: 1 },
  thumb: {
    width: 120 * scale,
    height: 76 * scale,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  wide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 104 * scale,
    paddingHorizontal: 14,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  pressed: { opacity: 0.75 },
});
