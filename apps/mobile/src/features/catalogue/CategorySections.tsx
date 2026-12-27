import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from '@/features/ui/Icon';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { isPictureName, PICTURE_ICONS, PICTURES } from '@/features/ui/pictures';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { CategoryBlock, CategoryCell, CategoryGroup } from './categoryGroups';
import { CategoryPicture } from './CategoryPicture';
import { IconRow } from './IconRow';
import { productCount } from './materialFilters';

interface CategorySectionsProps {
  groups: readonly CategoryGroup[];
  nameOf: (slug: string) => string;
  /** How many products it holds; undefined until the server has counted. */
  countOf: (slug: string) => number | undefined;
  onOpen: (slug: string) => void;
}

type Cells = Omit<CategorySectionsProps, 'groups'>;

const iconOf = (slug: string): IconName => (isPictureName(slug) ? PICTURE_ICONS[slug] : 'blocks');
const hasPicture = (slug: string) => slug === 'cement' || (isPictureName(slug) && PICTURES[slug] !== null);

function detailOf({ countOf }: Cells, slug: string): string | undefined {
  const count = countOf(slug);
  return count === undefined ? undefined : productCount(count);
}

/** The drawn groups of categories: pictures, icon cards and rows. */
export function CategorySections({ groups, ...cells }: CategorySectionsProps) {
  return (
    <>
      {groups.map((group) => (
        <View key={group.title} style={styles.group}>
          <SectionTitle title={group.title} />
          {group.blocks.map((block, index) => (
            <Block key={index} block={block} cells={cells} />
          ))}
        </View>
      ))}
    </>
  );
}

function Block({ block, cells }: { block: CategoryBlock; cells: Cells }) {
  if (block.kind === 'rows') {
    return (
      // The card brings its own gap of 12.
      <View style={styles.rows}>
        <OverlapCard>
          {block.slugs.map((slug, index) => (
            <IconRow key={slug} icon={iconOf(slug)} title={cells.nameOf(slug)} detail={detailOf(cells, slug)} onPress={() => cells.onOpen(slug)} isRuled={index > 0} />
          ))}
        </OverlapCard>
      </View>
    );
  }
  if (block.kind === 'icons') {
    return (
      <View style={styles.columns}>
        {block.slugs.map((slug) => (
          <View key={slug} style={styles.column}>
            <IconCard slug={slug} cells={cells} />
          </View>
        ))}
      </View>
    );
  }
  return (
    <View style={styles.columns}>
      {block.columns.map((column) => (
        <View key={column[0]?.slug} style={styles.column}>
          {column.map((cell) =>
            hasPicture(cell.slug) ? <PictureCard key={cell.slug} cell={cell} cells={cells} /> : <IconCard key={cell.slug} slug={cell.slug} cells={cells} />,
          )}
        </View>
      ))}
    </View>
  );
}

/** The picture with the name on a white plate over its foot. */
function PictureCard({ cell: { slug, height }, cells }: { cell: CategoryCell; cells: Cells }) {
  const c = useColors();
  const name = cells.nameOf(slug);
  const detail = detailOf(cells, slug);
  return (
    <Pressable
      onPress={() => cells.onOpen(slug)}
      accessibilityRole="button"
      accessibilityLabel={[name, detail].filter(Boolean).join(', ')}
      // It may grow with large text.
      style={({ pressed }) => [styles.picture, { minHeight: height * scale, backgroundColor: c.tint }, pressed && styles.pressed]}
    >
      <CategoryPicture slug={slug} bagWidth={height * 0.68 * scale} />
      <View style={[styles.plate, { backgroundColor: c.overPhoto }]}>
        <Text style={[textStyles.labelSmall, { color: c.ink }]}>{name}</Text>
        {detail ? <Text style={[textStyles.note, { color: c.muted }]}>{detail}</Text> : null}
      </View>
    </Pressable>
  );
}

/** A white card: the icon in a circle, the name under it. */
function IconCard({ slug, cells }: { slug: string; cells: Cells }) {
  const c = useColors();
  const name = cells.nameOf(slug);
  const detail = detailOf(cells, slug);
  return (
    <Pressable
      onPress={() => cells.onOpen(slug)}
      accessibilityRole="button"
      accessibilityLabel={[name, detail].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.iconCard, { backgroundColor: c.page }, pressed && styles.pressed]}
    >
      <View style={[styles.circle, { backgroundColor: c.tint }]}>
        <Icon name={iconOf(slug)} size={20} color={c.ink} />
      </View>
      <View>
        <Text style={[textStyles.labelSmall, { color: c.ink }]}>{name}</Text>
        {detail ? <Text style={[textStyles.note, { color: c.muted }]}>{detail}</Text> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  group: { gap: 10 },
  rows: { marginTop: -12 },
  columns: { flexDirection: 'row', gap: 10 },
  column: { flex: 1, gap: 10 },
  picture: { flexGrow: 1, justifyContent: 'flex-end', alignItems: 'flex-start', padding: 8, borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' },
  plate: { maxWidth: '100%', paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.control, borderCurve: 'continuous' },
  iconCard: { flexGrow: 1, gap: 12, justifyContent: 'space-between', padding: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  circle: { width: 42, height: 42, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.75 },
});
