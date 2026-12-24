import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CutOut } from '@/features/ui/CutOut';
import { Icon, type IconName } from '@/features/ui/Icon';
import { PhotoLabel } from '@/features/ui/PhotoLabel';
import { PlainBag } from '@/features/ui/PlainBag';
import { isPictureName, PICTURE_ICONS, PICTURES } from '@/features/ui/pictures';
import { minTouch, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { CategoryBlock, CategoryCell, CategoryGroup } from './categoryGroups';
import { CategoryPicture } from './CategoryPicture';

const THIRDS = 3;
/** Drawn 160 and 192 wide. */
const BAG_WIDTH = 160 * scale;
const STEEL_WIDTH = 192 * scale;
const STEEL_HEIGHT = 92 * scale;
/** The drawn icon card. A tall block with no picture we may ship is kept this short, so it does not read as a photo that failed. */
const ICON_CARD_HEIGHT = 132;
/** What each cut-out takes from the foot of its cell, so that a name grown by large text stays clear of it. */
const CUT_OUT_ROOM: Readonly<Record<string, number>> = {
  cement: BAG_WIDTH * 1.34 - 14,
  steel: STEEL_HEIGHT + 6,
};

interface CategorySectionsProps {
  groups: readonly CategoryGroup[];
  nameOf: (slug: string) => string;
  onOpen: (slug: string) => void;
}

type Cells = Omit<CategorySectionsProps, 'groups'>;

/** The drawn groups of categories, each a mosaic of pictures. */
export function CategorySections({ groups, ...cells }: CategorySectionsProps) {
  const c = useColors();
  return (
    <>
      {groups.map((group) => (
        <View key={group.title} style={styles.group}>
          <Text accessibilityRole="header" style={[textStyles.titleSmall, { color: c.ink }]}>
            {group.title}
          </Text>
          <View style={styles.blocks}>
            {group.blocks.map((block, index) => (
              <Block key={index} block={block} {...cells} />
            ))}
          </View>
        </View>
      ))}
    </>
  );
}

function Block({ block, ...cells }: Cells & { block: CategoryBlock }) {
  if (block.kind === 'row') return <WideRow slug={block.slug} {...cells} />;
  if (block.kind === 'thirds') {
    return (
      <View style={styles.thirds}>
        {block.slugs.map((slug) => (
          <Third key={slug} slug={slug} {...cells} />
        ))}
        {Array.from({ length: THIRDS - block.slugs.length }, (_, spare) => (
          <View key={spare} style={styles.spare} />
        ))}
      </View>
    );
  }
  return (
    <View style={styles.columns}>
      {block.columns.map((column, index) => (
        <View key={column[0]?.slug} style={[styles.column, { flex: block.flex?.[index] ?? 1 }]}>
          {column.map((cell) => (
            <Cell key={cell.slug} cell={cell} {...cells} />
          ))}
        </View>
      ))}
    </View>
  );
}

const iconOf = (slug: string): IconName => (isPictureName(slug) ? PICTURE_ICONS[slug] : 'box');

/** One block of a column, drawn by what we have to show for it. */
function Cell({ cell: { slug, height }, nameOf, onOpen }: Cells & { cell: CategoryCell }) {
  const c = useColors();
  const name = nameOf(slug);
  const isCutOut = slug === 'cement' || slug === 'steel';
  const isIconCard = !isCutOut && (!isPictureName(slug) || PICTURES[slug] === null);

  return (
    <Pressable
      onPress={() => onOpen(slug)}
      accessibilityRole="button"
      accessibilityLabel={name}
      style={({ pressed }) => [
        styles.cell,
        // Every cell may grow with large text.
        { minHeight: (isIconCard ? Math.min(height, ICON_CARD_HEIGHT) : height) * scale, paddingBottom: CUT_OUT_ROOM[slug] },
        !isCutOut && !isIconCard && styles.pictured,
        { backgroundColor: isCutOut || isIconCard ? c.materialsPale : c.line },
        pressed && styles.pressed,
      ]}
    >
      {slug === 'cement' ? (
        <View style={styles.bag}>
          <PlainBag width={BAG_WIDTH} />
        </View>
      ) : null}
      {slug === 'steel' ? (
        <View style={styles.steel}>
          <CutOut name="steelCut" height={STEEL_HEIGHT} />
        </View>
      ) : null}
      {isCutOut ? <Text style={[textStyles.heading, styles.cutName, { color: c.ink }]}>{name}</Text> : null}
      {isIconCard ? (
        <View style={styles.iconCard}>
          <View style={[styles.plate, { backgroundColor: c.materials }]}>
            <Icon name={iconOf(slug)} size={24} color={c.ink} />
          </View>
          <Text style={[textStyles.labelSmall, { color: c.ink }]}>{name}</Text>
        </View>
      ) : null}
      {!isCutOut && !isIconCard ? (
        <>
          <CategoryPicture slug={slug} />
          <View style={styles.label}>
            <PhotoLabel label={name} />
          </View>
        </>
      ) : null}
    </Pressable>
  );
}

/** A small tile: the picture with the name under it. */
function Third({ slug, nameOf, onOpen }: Cells & { slug: string }) {
  const c = useColors();
  const name = nameOf(slug);
  return (
    <Pressable
      onPress={() => onOpen(slug)}
      accessibilityRole="button"
      accessibilityLabel={name}
      style={({ pressed }) => [styles.third, { backgroundColor: c.page, borderColor: c.line }, pressed && styles.pressed]}
    >
      <View style={styles.thirdPicture}>
        <CategoryPicture slug={slug} />
      </View>
      <View style={[styles.thirdName, { backgroundColor: c.page }]}>
        <Text style={[textStyles.noteStrong, { color: c.ink }]}>{name}</Text>
      </View>
    </Pressable>
  );
}

/** The full width: an icon, the name and an arrow. */
function WideRow({ slug, nameOf, onOpen }: Cells & { slug: string }) {
  const c = useColors();
  const name = nameOf(slug);
  return (
    <Pressable
      onPress={() => onOpen(slug)}
      accessibilityRole="button"
      accessibilityLabel={name}
      style={({ pressed }) => [styles.wide, { backgroundColor: c.materialsPale }, pressed && styles.pressed]}
    >
      <View style={[styles.plate, { backgroundColor: c.materials }]}>
        <Icon name={iconOf(slug)} size={24} color={c.ink} />
      </View>
      <Text style={[textStyles.labelSmall, styles.wideName, { color: c.ink }]}>{name}</Text>
      <Icon name="chevronRight" size={20} color={c.ink} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  group: { paddingTop: 32 },
  blocks: { marginTop: 14, gap: 12 },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  column: { gap: 12 },
  thirds: { flexDirection: 'row', gap: 10 },
  spare: { flex: 1 },
  cell: { borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' },
  bag: { position: 'absolute', left: 14, bottom: -14 },
  // Wider than its block, which cuts the far end off, as drawn.
  steel: { position: 'absolute', left: 0, bottom: 6, width: STEEL_WIDTH },
  cutName: { paddingHorizontal: 16, paddingTop: 14 },
  iconCard: { flexGrow: 1, gap: 12, justifyContent: 'space-between', alignItems: 'flex-start', padding: 14 },
  plate: { width: minTouch, height: minTouch, borderRadius: radius.control, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  pictured: { justifyContent: 'flex-end' },
  label: { padding: 8 },
  third: { flex: 1, borderWidth: 1, borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' },
  thirdPicture: { height: 92 * scale, overflow: 'hidden' },
  thirdName: { flexGrow: 1, minHeight: 52, padding: 8, justifyContent: 'center' },
  wide: { minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, paddingRight: 16, borderRadius: radius.card, borderCurve: 'continuous' },
  wideName: { flex: 1 },
  pressed: { opacity: 0.75 },
});
