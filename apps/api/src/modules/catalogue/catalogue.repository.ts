import { and, asc, count, desc, eq, ilike, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { alias } from 'drizzle-orm/pg-core';

import { BadRequestError } from '../../platform/http/app-error.js';
import {
  brands,
  categories,
  offers,
  productGroupSuggestions,
  productGroups,
  skus,
  subcategories,
  subcategorySuggestions,
} from './catalogue.schema.js';
import type { ProductDetailsChange } from './product-details.js';
import { brandSlug, type NewProduct } from './product-import.js';
import type { SubcategoryMatch } from './subcategory-rules.js';
import type { GroupSuggestion } from './group-suggestions.js';

export interface SaveProductGroup {
  id: string | null;
  name: string;
  category: string;
  brand: string;
  optionNames: string[];
  isActive: boolean;
  options: { skuId: string; values: Record<string, string> }[];
}

/** A suggestion's products, sorted: the same products are the same suggestion. */
export function suggestionFingerprint(suggestion: Pick<GroupSuggestion, 'options'>): string {
  return suggestion.options
    .map((option) => option.skuId)
    .sort()
    .join(',');
}

export interface SaveProduct {
  id: string | null;
  skuCode: string;
  name: string;
  category: string;
  brand: string;
  unit: string;
  gstRateBp: number;
  // `undefined` on an update leaves the column as it is; Drizzle skips it.
  specification: string | undefined;
  specs: { label: string; value: string }[] | undefined;
  description: string | undefined;
  features: string[] | undefined;
  images: string[] | undefined;
  hsnCode: string | null | undefined;
  /**
   * Null for none. Left out on an edit, it is kept while it still belongs to
   * the product's category, and cleared when the category moves away from it.
   */
  subcategory: string | null | undefined;
  /** The type inside the sub-category; undefined keeps it while the sub-category stays. */
  productType: string | null | undefined;
  imageUrl: string | null | undefined;
  badge: string | null | undefined;
  deliveryTime: string | null | undefined;
  isQrVerified: boolean | undefined;
  isActive: boolean | undefined;
}

const PRODUCT_COLUMNS = {
  id: skus.id,
  subcategory: skus.subcategory,
  productType: skus.productType,
  skuCode: skus.skuCode,
  name: skus.name,
  category: skus.category,
  categoryName: categories.name,
  brand: skus.brand,
  specification: skus.specification,
  unit: skus.unit,
  gstRateBp: skus.gstRateBp,
  imageUrl: skus.imageUrl,
  badge: skus.badge,
  deliveryTime: skus.deliveryTime,
  isQrVerified: skus.isQrVerified,
  isActive: skus.isActive,
  specs: skus.specs,
  description: skus.description,
  features: skus.features,
  images: skus.images,
  hsnCode: skus.hsnCode,
};

/** The placeholder the research import wrote where a source had no brand. */
export const UNBRANDED = 'Unbranded';

/** The column default. Right for steel, wrong for cement, unconfirmed for most. */
export const DEFAULT_GST_BP = 1800;

export interface ProductFilter {
  q: string;
  category: string | null;
  status: 'all' | 'active' | 'retired';
  needs: 'brand' | 'gst' | null;
  page: number;
  limit: number;
}

/**
 * Built once and used for both the page and its count, so the number at the
 * bottom of the screen can never disagree with the rows above it.
 */
function productConditions(filter: ProductFilter) {
  const conditions = [];

  if (filter.q !== '') {
    // Name, brand or code — a person looking for a product remembers one of
    // the three and should not have to say which.
    const term = `%${filter.q}%`;
    conditions.push(
      or(ilike(skus.name, term), ilike(skus.brand, term), ilike(skus.skuCode, term)),
    );
  }
  if (filter.category !== null) conditions.push(eq(skus.category, filter.category));
  if (filter.status !== 'all') conditions.push(eq(skus.isActive, filter.status === 'active'));
  if (filter.needs === 'brand') conditions.push(eq(skus.brand, UNBRANDED));
  if (filter.needs === 'gst') conditions.push(eq(skus.gstRateBp, DEFAULT_GST_BP));

  return conditions;
}

export class CatalogueRepository {
  constructor(private readonly database: NodePgDatabase) {}

  /** What a buyer's category menu is built from. Retired ones are not in it. */
  async listActiveCategories() {
    return this.database
      .select({
        slug: categories.slug,
        name: categories.name,
        sortOrder: categories.sortOrder,
        isActive: categories.isActive,
      })
      .from(categories)
      .where(eq(categories.isActive, true))
      .orderBy(asc(categories.sortOrder), asc(categories.name));
  }

  /** Everything, retired included — the admin has to be able to bring one back. */
  async listAllCategories() {
    return this.database
      .select({
        slug: categories.slug,
        name: categories.name,
        sortOrder: categories.sortOrder,
        isActive: categories.isActive,
      })
      .from(categories)
      .orderBy(asc(categories.sortOrder), asc(categories.name));
  }

  /**
   * Adds a category or changes one that exists.
   *
   * An upsert on the slug, because the slug is the identity: sending one that
   * already exists is a rename or a reordering, not a mistake worth an error.
   */
  async saveCategory(input: {
    slug: string;
    name: string;
    sortOrder: number;
    isActive: boolean;
  }) {
    const [row] = await this.database
      .insert(categories)
      .values(input)
      .onConflictDoUpdate({
        target: categories.slug,
        set: {
          name: input.name,
          sortOrder: input.sortOrder,
          isActive: input.isActive,
          updatedAt: new Date(),
        },
      })
      .returning({
        slug: categories.slug,
        name: categories.name,
        sortOrder: categories.sortOrder,
        isActive: categories.isActive,
      });

    return row ?? null;
  }

  /**
   * Products with no sub-category, or none of its types, and no suggestion
   * waiting: what the sub-category script reads.
   */
  async listProductsForSubcategorySuggestions() {
    return this.database
      .select({
        id: skus.id,
        name: skus.name,
        specification: skus.specification,
        category: skus.category,
        subcategory: skus.subcategory,
      })
      .from(skus)
      .where(
        and(
          isNull(skus.productType),
          sql`not exists (select 1 from ${subcategorySuggestions} where ${subcategorySuggestions.skuId} = ${skus.id} and ${subcategorySuggestions.status} = 'pending')`,
        ),
      )
      .orderBy(asc(skus.skuCode));
  }

  /** Records new suggestions; one already made for that product and sub-category, of any status, is skipped. */
  async addSubcategorySuggestions(rows: (SubcategoryMatch & { skuId: string })[]) {
    if (rows.length === 0) return 0;
    let added = 0;
    // In batches, so a whole catalogue is not one statement.
    for (let start = 0; start < rows.length; start += 500) {
      const saved = await this.database
        .insert(subcategorySuggestions)
        .values(
          rows.slice(start, start + 500).map((row) => ({
            skuId: row.skuId,
            categorySlug: row.category,
            subcategorySlug: row.subcategory,
            matched: row.matched.slice(0, 80),
          })),
        )
        .onConflictDoNothing({ target: [subcategorySuggestions.skuId, subcategorySuggestions.subcategorySlug] })
        .returning({ id: subcategorySuggestions.id });
      added += saved.length;
    }
    return added;
  }

  /** Waiting suggestions, a page at a time, optionally for one current category. */
  async listPendingSubcategorySuggestions(filter: { category: string | null; page: number; limit: number }) {
    const current = alias(categories, 'current_category');
    const parent = alias(subcategories, 'parent_subcategory');
    const where = and(
      eq(subcategorySuggestions.status, 'pending'),
      filter.category === null ? undefined : eq(skus.category, filter.category),
    );
    const [items, [counted]] = await Promise.all([
      this.database
        .select({
          id: subcategorySuggestions.id,
          skuId: skus.id,
          skuCode: skus.skuCode,
          name: skus.name,
          currentCategory: skus.category,
          currentCategoryName: current.name,
          category: subcategorySuggestions.categorySlug,
          categoryName: categories.name,
          subcategory: subcategorySuggestions.subcategorySlug,
          // A type reads with its sub-category: "Wires & Cables › Copper Wires".
          subcategoryName: sql<string>`case when ${parent.name} is null then ${subcategories.name} else ${parent.name} || ' › ' || ${subcategories.name} end`,
          matched: subcategorySuggestions.matched,
        })
        .from(subcategorySuggestions)
        .innerJoin(skus, eq(skus.id, subcategorySuggestions.skuId))
        .innerJoin(current, eq(current.slug, skus.category))
        .innerJoin(categories, eq(categories.slug, subcategorySuggestions.categorySlug))
        .innerJoin(subcategories, eq(subcategories.slug, subcategorySuggestions.subcategorySlug))
        .leftJoin(parent, eq(parent.slug, subcategories.parentSlug))
        .where(where)
        .orderBy(asc(subcategorySuggestions.categorySlug), asc(subcategorySuggestions.subcategorySlug), asc(skus.skuCode))
        .limit(filter.limit)
        .offset((filter.page - 1) * filter.limit),
      this.database
        .select({ total: count() })
        .from(subcategorySuggestions)
        .innerJoin(skus, eq(skus.id, subcategorySuggestions.skuId))
        .where(where),
    ]);
    return { items, total: Number(counted?.total ?? 0) };
  }

  /**
   * Approves or dismisses waiting suggestions, all in one transaction. An
   * approval puts the product in that sub-category, and moves it to the
   * suggested category when that is another. A suggested type brings its
   * sub-category with it. Returns how many were decided.
   */
  async decideSubcategorySuggestions(ids: string[], decision: 'approved' | 'dismissed', by: string) {
    if (ids.length === 0) return 0;
    return this.database.transaction(async (tx) => {
      const decided = await tx
        .update(subcategorySuggestions)
        .set({ status: decision, decidedBy: by, decidedAt: new Date() })
        .where(and(inArray(subcategorySuggestions.id, ids), eq(subcategorySuggestions.status, 'pending')))
        .returning({
          skuId: subcategorySuggestions.skuId,
          category: subcategorySuggestions.categorySlug,
          subcategory: subcategorySuggestions.subcategorySlug,
        });
      if (decision === 'approved') {
        const parents = new Map(
          (
            await tx
              .select({ slug: subcategories.slug, parentSlug: subcategories.parentSlug })
              .from(subcategories)
              .where(inArray(subcategories.slug, [...new Set(decided.map((row) => row.subcategory))]))
          ).map((row) => [row.slug, row.parentSlug]),
        );
        for (const row of decided) {
          const parentSlug = parents.get(row.subcategory) ?? null;
          await tx
            .update(skus)
            .set({
              category: row.category,
              subcategory: parentSlug ?? row.subcategory,
              productType: parentSlug === null ? null : row.subcategory,
              updatedAt: new Date(),
            })
            .where(eq(skus.id, row.skuId));
        }
      }
      return decided.length;
    });
  }

  /** Every sub-category and type, retired included, in each category's order. */
  async listSubcategories() {
    // One pass over the products, not one per shelf. `union` counts a product
    // once on a shelf it names as both sub-category and type.
    const products = sql`(select shelf.slug, count(*)::int as total from ${skus}
      cross join lateral (select ${skus.subcategory} union select ${skus.productType}) as shelf(slug)
      group by shelf.slug) as products`;
    return this.database
      .select({
        slug: subcategories.slug,
        categorySlug: subcategories.categorySlug,
        parentSlug: subcategories.parentSlug,
        name: subcategories.name,
        sortOrder: subcategories.sortOrder,
        isActive: subcategories.isActive,
        productCount: sql<number>`coalesce(products.total, 0)`,
      })
      .from(subcategories)
      .leftJoin(products, sql`products.slug = ${subcategories.slug}`)
      .orderBy(asc(subcategories.categorySlug), asc(subcategories.sortOrder), asc(subcategories.name));
  }

  async findSubcategory(slug: string) {
    const [row] = await this.database
      .select({
        slug: subcategories.slug,
        categorySlug: subcategories.categorySlug,
        parentSlug: subcategories.parentSlug,
        isActive: subcategories.isActive,
      })
      .from(subcategories)
      .where(eq(subcategories.slug, slug));
    return row ?? null;
  }

  /**
   * Adds a sub-category or type, or changes one, by its slug. Its category and
   * parent are set when it is made and never moved: products in it would
   * silently change shelf.
   */
  async saveSubcategory(input: { slug: string; categorySlug: string; parentSlug: string | null; name: string; sortOrder: number; isActive: boolean }) {
    const [row] = await this.database
      .insert(subcategories)
      .values(input)
      .onConflictDoUpdate({
        target: subcategories.slug,
        set: { name: input.name, sortOrder: input.sortOrder, isActive: input.isActive, updatedAt: new Date() },
      })
      .returning({
        slug: subcategories.slug,
        categorySlug: subcategories.categorySlug,
        parentSlug: subcategories.parentSlug,
        name: subcategories.name,
        sortOrder: subcategories.sortOrder,
        isActive: subcategories.isActive,
      });
    return row ?? null;
  }

  async findCategory(slug: string) {
    const [row] = await this.database
      .select({ slug: categories.slug, isActive: categories.isActive })
      .from(categories)
      .where(eq(categories.slug, slug));

    return row ?? null;
  }

  /**
   * A page of products, with how many sellers are pricing each.
   *
   * The offer count is here rather than left to the screen because retiring a
   * product takes every live offer on it off sale — that is worth seeing
   * before the decision, not after.
   *
   * Paged and filtered in SQL. This returned the whole catalogue when the
   * catalogue was twelve products; one import made it six hundred, and the
   * scrape would make it forty thousand. A screen cannot filter what a browser
   * cannot hold.
   */
  async listProducts(filter: ProductFilter) {
    const where = and(...productConditions(filter));
    const offset = (filter.page - 1) * filter.limit;

    const [items, [totals]] = await Promise.all([
      this.database
        .select({
          ...PRODUCT_COLUMNS,
          offerCount: this.database.$count(
            offers,
            and(eq(offers.skuId, skus.id), eq(offers.isActive, true)),
          ),
        })
        .from(skus)
        .innerJoin(categories, eq(categories.slug, skus.category))
        .where(where)
        .orderBy(asc(categories.sortOrder), asc(skus.skuCode))
        .limit(filter.limit)
        .offset(offset),
      this.database.select({ total: count() }).from(skus).where(where),
    ]);

    return { items, total: totals?.total ?? 0 };
  }

  /**
   * How much unfinished work is left, across the catalogue rather than the page.
   *
   * A badge that counts only what is on screen tells somebody they are nearly
   * done when they have five hundred rows to go.
   */
  async countProductsNeedingAttention() {
    const [row] = await this.database
      .select({
        needsBrandCount: sql<number>`count(*) filter (where ${skus.brand} = ${UNBRANDED})::int`,
        needsGstCount: sql<number>`count(*) filter (where ${skus.gstRateBp} = ${DEFAULT_GST_BP})::int`,
      })
      .from(skus);

    return { needsBrandCount: row?.needsBrandCount ?? 0, needsGstCount: row?.needsGstCount ?? 0 };
  }

  /**
   * One GST rate across many products.
   *
   * Scoped by category or by explicit ids, never by nothing: "all products"
   * would be one wrong click away from taxing the whole catalogue at 5%, and
   * the screen offers no way back from that.
   */
  async setGstForProducts(gstRateBp: number, scope: { category?: string; ids?: string[] }) {
    const target =
      scope.category !== undefined
        ? eq(skus.category, scope.category)
        : inArray(skus.id, scope.ids ?? []);

    const changed = await this.database
      .update(skus)
      .set({ gstRateBp, updatedAt: new Date() })
      .where(target)
      .returning({ id: skus.id });

    return changed.length;
  }

  /**
   * Every brand, with how many products carry it.
   *
   * The count is the whole point of the screen: a brand on one product beside
   * the same brand on sixteen is almost always a spelling that needs folding
   * into the other.
   */
  async listBrands() {
    return this.database
      .select({
        slug: brands.slug,
        name: brands.name,
        sortOrder: brands.sortOrder,
        isActive: brands.isActive,
        productCount: this.database.$count(skus, eq(skus.brand, brands.slug)),
      })
      .from(brands)
      .orderBy(asc(brands.sortOrder), asc(brands.name));
  }

  async findBrand(slug: string) {
    const [row] = await this.database.select().from(brands).where(eq(brands.slug, slug));
    return row ?? null;
  }

  /** Renames a brand or retires it. The slug never changes — products name it. */
  async saveBrand(input: { slug: string; name: string; sortOrder: number; isActive: boolean }) {
    const [row] = await this.database
      .insert(brands)
      .values(input)
      .onConflictDoUpdate({
        target: brands.slug,
        set: {
          name: input.name,
          sortOrder: input.sortOrder,
          isActive: input.isActive,
          updatedAt: new Date(),
        },
      })
      .returning();

    return row ?? null;
  }

  /**
   * Folds one brand into another and removes the duplicate.
   *
   * Deleted rather than retired, unlike a category. A retired category is a
   * line the business stopped selling and products still point at it; a merged
   * brand is a spelling that should never have existed, nothing references it
   * once the products move, and leaving it in the list is one more wrong answer
   * for the next person to pick.
   *
   * One transaction: products left pointing at a brand that had been deleted
   * would violate the key, and half a merge is worse than none.
   */
  async mergeBrands(fromSlug: string, intoSlug: string) {
    return this.database.transaction(async (tx) => {
      const moved = await tx
        .update(skus)
        .set({ brand: intoSlug, updatedAt: new Date() })
        .where(eq(skus.brand, fromSlug))
        .returning({ id: skus.id });

      await tx.delete(brands).where(eq(brands.slug, fromSlug));

      return { moved: moved.length };
    });
  }

  /** Whether some *other* product already answers to this code. */
  async findBySkuCode(skuCode: string, excludingId: string | null) {
    const [row] = await this.database
      .select({ id: skus.id })
      .from(skus)
      .where(
        excludingId === null
          ? eq(skus.skuCode, skuCode)
          : and(eq(skus.skuCode, skuCode), ne(skus.id, excludingId)),
      );

    return row ?? null;
  }

  /** A product's photo as stored, so an edit can send a legacy path back unchanged. */
  async findProductImageUrl(id: string) {
    const [row] = await this.database
      .select({ imageUrl: skus.imageUrl })
      .from(skus)
      .where(eq(skus.id, id));

    return row ?? null;
  }

  /** Which of these codes no product has. */
  async findMissingSkuCodes(skuCodes: string[]): Promise<string[]> {
    const found = await this.database.select({ skuCode: skus.skuCode }).from(skus).where(inArray(skus.skuCode, skuCodes));
    const known = new Set(found.map((row) => row.skuCode));
    return skuCodes.filter((code) => !known.has(code));
  }

  /** Every product on sale, with what the details sheet shows and fills. */
  async listProductDetails() {
    const type = alias(subcategories, 'type');
    return this.database
      .select({
        skuCode: skus.skuCode,
        name: skus.name,
        brandName: brands.name,
        specification: skus.specification,
        categoryName: categories.name,
        subcategoryName: subcategories.name,
        productTypeName: type.name,
        unit: skus.unit,
        hsnCode: skus.hsnCode,
        description: skus.description,
        features: skus.features,
        specs: skus.specs,
        photoCount: sql<number>`((${skus.imageUrl} is not null)::int + jsonb_array_length(${skus.images}))::int`,
      })
      .from(skus)
      .innerJoin(categories, eq(categories.slug, skus.category))
      .innerJoin(brands, eq(brands.slug, skus.brand))
      .leftJoin(subcategories, eq(subcategories.slug, skus.subcategory))
      .leftJoin(type, eq(type.slug, skus.productType))
      .where(eq(skus.isActive, true))
      .orderBy(asc(categories.sortOrder), asc(skus.name), asc(skus.skuCode));
  }

  /** One statement for the whole batch, so it is all saved or none of it. */
  async setProductDetails(rows: ProductDetailsChange[]): Promise<number> {
    const list = JSON.stringify(
      rows.map((row) => ({
        sku_code: row.skuCode,
        description: row.description,
        features: row.features,
        specs: row.specs,
        hsn_code: row.hsnCode,
      })),
    );
    const changed = await this.database
      .update(skus)
      .set({
        description: sql`coalesce(sheet.description, ${skus.description})`,
        features: sql`coalesce(sheet.features, ${skus.features})`,
        specs: sql`coalesce(sheet.specs, ${skus.specs})`,
        hsnCode: sql`coalesce(sheet.hsn_code, ${skus.hsnCode})`,
        updatedAt: new Date(),
      })
      .from(
        sql`jsonb_to_recordset(${list}::jsonb) as sheet(sku_code text, description text, features jsonb, specs jsonb, hsn_code text)`,
      )
      .where(sql`sheet.sku_code = ${skus.skuCode}`)
      .returning({ id: skus.id });
    return changed.length;
  }

  /** Puts products on sale or takes them off; only the ones that change are counted. */
  async setProductsActive(isActive: boolean, scope: { brand: string } | { ids: string[] }): Promise<number> {
    const changed = await this.database
      .update(skus)
      .set({ isActive, updatedAt: new Date() })
      .where(
        and(
          'brand' in scope ? eq(skus.brand, scope.brand) : inArray(skus.id, scope.ids),
          ne(skus.isActive, isActive),
        ),
      )
      .returning({ id: skus.id });
    return changed.length;
  }

  /** Adds new products, with the brands and groups they need, all or none. */
  async importProducts(rows: NewProduct[]): Promise<{ added: number; skipped: string[]; newBrands: string[] }> {
    return this.database.transaction(async (tx) => {
      // One import at a time: two at once could make the same brand or group twice.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('catalogue.import'))`);

      const key = (name: string) => name.toLowerCase();
      const known = await tx.select({ slug: brands.slug, name: brands.name }).from(brands).orderBy(desc(brands.slug));
      const slugs = new Set(known.map((brand) => brand.slug));
      const brandOf = new Map(known.map((brand) => [key(brand.name), brand.slug]));
      const newBrands: { slug: string; name: string }[] = [];
      for (const { brandName } of rows) {
        if (brandOf.has(key(brandName))) continue;
        const base = brandSlug(brandName);
        let slug = base;
        for (let next = 2; slugs.has(slug); next += 1) slug = `${base}_${next}`;
        slugs.add(slug);
        brandOf.set(key(brandName), slug);
        newBrands.push({ slug, name: brandName });
      }
      if (newBrands.length > 0) await tx.insert(brands).values(newBrands);
      const slugFor = (row: NewProduct) => brandOf.get(key(row.brandName)) as string;

      const taken = new Set(
        (
          await tx
            .select({ skuCode: skus.skuCode })
            .from(skus)
            .where(inArray(skus.skuCode, rows.map((row) => row.skuCode)))
        ).map((row) => row.skuCode),
      );
      const fresh = rows.filter((row) => !taken.has(row.skuCode));

      const groupKey = (name: string, category: string, brand: string) => [key(name), category, brand].join('\u0000');
      const names = [...new Set(fresh.flatMap((row) => (row.group ? [key(row.group.name)] : [])))];
      const groupOf = new Map(
        (names.length === 0
          ? []
          : await tx
              .select({
                id: productGroups.id,
                name: productGroups.name,
                category: productGroups.category,
                brand: productGroups.brand,
                optionNames: productGroups.optionNames,
              })
              .from(productGroups)
              .where(inArray(sql`lower(${productGroups.name})`, names))
        ).map((group) => [groupKey(group.name, group.category, group.brand), group]),
      );
      for (const row of fresh) {
        if (row.group === null) continue;
        const at = groupKey(row.group.name, row.category, slugFor(row));
        const group = groupOf.get(at);
        if (group === undefined) {
          const [made] = await tx
            .insert(productGroups)
            .values({ name: row.group.name, category: row.category, brand: slugFor(row), optionNames: row.group.optionNames })
            .returning();
          if (made === undefined) throw new Error('a product group was not saved');
          groupOf.set(at, made);
        } else if (group.optionNames.join('\u0000') !== row.group.optionNames.join('\u0000')) {
          throw new BadRequestError(
            'OPTION_NAMES_DIFFER',
            `${row.skuCode}: "${group.name}" has the options ${group.optionNames.join(', ')}. Use the same ones, in that order.`,
          );
        }
      }

      const added =
        fresh.length === 0
          ? []
          : await tx
              .insert(skus)
              .values(
                fresh.map((row) => ({
                  skuCode: row.skuCode,
                  name: row.name,
                  category: row.category,
                  subcategory: row.subcategory,
                  productType: row.productType,
                  brand: slugFor(row),
                  specification: row.specification,
                  unit: row.unit,
                  gstRateBp: row.gstRateBp,
                  hsnCode: row.hsnCode,
                  description: row.description,
                  features: row.features,
                  specs: row.specs,
                  groupId: row.group ? groupOf.get(groupKey(row.group.name, row.category, slugFor(row)))?.id : null,
                  optionValues: row.group?.values ?? {},
                })),
              )
              // The same size of the same product under another code is one we have.
              .onConflictDoNothing()
              .returning({ skuCode: skus.skuCode });
      const addedCodes = new Set(added.map((row) => row.skuCode));
      return {
        added: added.length,
        skipped: rows.map((row) => row.skuCode).filter((code) => !addedCodes.has(code)),
        newBrands: newBrands.map((brand) => brand.name),
      };
    });
  }

  /**
   * Puts one photo on every product named: position 1 is the main photo, 2
   * onwards the gallery's, replacing what is there or added at the end. One
   * statement, so two uploads for one product cannot undo each other.
   */
  async setProductPhoto(skuCodes: string[], position: number, url: string): Promise<string[]> {
    const at = position - 2;
    const changed = await this.database
      .update(skus)
      .set({
        ...(position === 1
          ? { imageUrl: url }
          : {
              images: sql`case when jsonb_array_length(${skus.images}) > ${at}::int
                then jsonb_set(${skus.images}, array[${String(at)}]::text[], to_jsonb(${url}::text))
                else ${skus.images} || to_jsonb(${url}::text) end`,
            }),
        updatedAt: new Date(),
      })
      .where(inArray(skus.skuCode, skuCodes))
      .returning({ skuCode: skus.skuCode });
    return changed.map((row) => row.skuCode);
  }

  async saveProduct(input: SaveProduct) {
    // Kept when left out, unless the product moved to another category.
    const subcategory =
      input.subcategory === undefined
        ? sql`case when (select ${subcategories.categorySlug} from ${subcategories} where ${subcategories.slug} = ${skus.subcategory}) = ${input.category} then ${skus.subcategory} else null end`
        : input.subcategory;
    // And the type, unless the product's sub-category changed under it.
    const productType =
      input.productType === undefined
        ? sql`case when (select ${subcategories.parentSlug} from ${subcategories} where ${subcategories.slug} = ${skus.productType}) = (${subcategory}) then ${skus.productType} else null end`
        : input.productType;
    const values = {
      skuCode: input.skuCode,
      name: input.name,
      category: input.category,
      brand: input.brand,
      specification: input.specification,
      specs: input.specs,
      description: input.description,
      features: input.features,
      images: input.images,
      hsnCode: input.hsnCode,
      subcategory,
      productType,
      unit: input.unit,
      gstRateBp: input.gstRateBp,
      imageUrl: input.imageUrl,
      badge: input.badge,
      deliveryTime: input.deliveryTime,
      isQrVerified: input.isQrVerified,
      isActive: input.isActive,
      updatedAt: new Date(),
    };

    const saved =
      input.id === null
        ? await this.database.insert(skus).values(values).returning({ id: skus.id })
        : await this.database
            .update(skus)
            .set(values)
            .where(eq(skus.id, input.id))
            .returning({ id: skus.id });

    const id = saved[0]?.id;
    if (id === undefined) return null;

    // Read back through the same join the list uses, so a product looks the
    // same the moment it is saved as it will on the next page load.
    const [row] = await this.database
      .select({ ...PRODUCT_COLUMNS, offerCount: sql<number>`0::int` })
      .from(skus)
      .innerJoin(categories, eq(categories.slug, skus.category))
      .where(eq(skus.id, id));

    return row ?? null;
  }

  /** Up to 100 products with options, newest first, each with its options in one query. */
  async listGroups(q: string) {
    const groups = await this.database
      .select({
        id: productGroups.id,
        name: productGroups.name,
        category: productGroups.category,
        categoryName: categories.name,
        brand: productGroups.brand,
        optionNames: productGroups.optionNames,
        isActive: productGroups.isActive,
      })
      .from(productGroups)
      .innerJoin(categories, eq(categories.slug, productGroups.category))
      .where(q === '' ? undefined : ilike(productGroups.name, `%${q}%`))
      .orderBy(sql`${productGroups.createdAt} desc`)
      .limit(100);

    return this.withOptions(groups);
  }

  async findGroup(id: string) {
    const [group] = await this.database
      .select({
        id: productGroups.id,
        name: productGroups.name,
        category: productGroups.category,
        categoryName: categories.name,
        brand: productGroups.brand,
        optionNames: productGroups.optionNames,
        isActive: productGroups.isActive,
      })
      .from(productGroups)
      .innerJoin(categories, eq(categories.slug, productGroups.category))
      .where(eq(productGroups.id, id));
    if (group === undefined) return null;

    const [withOptions] = await this.withOptions([group]);
    return withOptions ?? null;
  }

  /**
   * Every product not yet an option of anything, nor in a suggestion still
   * waiting for the team: what the suggestion script reads.
   */
  async listUngroupedProducts() {
    const waiting = sql`exists (
      select 1 from ${productGroupSuggestions}
      where ${productGroupSuggestions.status} = 'pending'
        and ${productGroupSuggestions.options} @> jsonb_build_array(jsonb_build_object('skuId', ${skus.id}::text))
    )`;
    return this.database
      .select({
        id: skus.id,
        skuCode: skus.skuCode,
        name: skus.name,
        brand: skus.brand,
        brandName: brands.name,
        category: skus.category,
        unit: skus.unit,
        specification: skus.specification,
      })
      .from(skus)
      .innerJoin(brands, eq(brands.slug, skus.brand))
      .where(and(sql`${skus.groupId} is null`, sql`not ${waiting}`))
      .orderBy(asc(skus.skuCode));
  }

  /**
   * Records suggestions the team has not seen. One with the same products as
   * an earlier one, waiting, approved or dismissed, is skipped: a dismissed
   * suggestion stays dismissed however often the script runs.
   */
  async addGroupSuggestions(suggestions: GroupSuggestion[]) {
    if (suggestions.length === 0) return 0;
    const added = await this.database
      .insert(productGroupSuggestions)
      .values(
        suggestions.map((suggestion) => ({
          name: suggestion.name,
          category: suggestion.category,
          brand: suggestion.brand,
          optionNames: suggestion.optionNames,
          options: suggestion.options.map(({ skuId, values }) => ({ skuId, values })),
          fingerprint: suggestionFingerprint(suggestion),
        })),
      )
      .onConflictDoNothing({ target: productGroupSuggestions.fingerprint })
      .returning({ id: productGroupSuggestions.id });
    return added.length;
  }

  /** Suggestions waiting for the team, oldest first, each option with its product's code and name. */
  async listPendingSuggestions() {
    const rows = await this.database
      .select({
        id: productGroupSuggestions.id,
        name: productGroupSuggestions.name,
        category: productGroupSuggestions.category,
        categoryName: categories.name,
        brand: productGroupSuggestions.brand,
        optionNames: productGroupSuggestions.optionNames,
        options: productGroupSuggestions.options,
        createdAt: productGroupSuggestions.createdAt,
      })
      .from(productGroupSuggestions)
      .innerJoin(categories, eq(categories.slug, productGroupSuggestions.category))
      .where(eq(productGroupSuggestions.status, 'pending'))
      .orderBy(asc(productGroupSuggestions.createdAt), asc(productGroupSuggestions.name))
      .limit(200);

    // The products behind every option on the page, in one read.
    const ids = [...new Set(rows.flatMap((row) => row.options.map((option) => option.skuId)))];
    const products =
      ids.length === 0
        ? []
        : await this.database
            .select({ id: skus.id, skuCode: skus.skuCode, name: skus.name, groupId: skus.groupId })
            .from(skus)
            .where(inArray(skus.id, ids));
    const byId = new Map(products.map((product) => [product.id, product]));

    return rows.map((row) => ({
      ...row,
      options: row.options.flatMap((option) => {
        const product = byId.get(option.skuId);
        return product
          ? [{ skuId: product.id, skuCode: product.skuCode, name: product.name, values: option.values, groupId: product.groupId }]
          : [];
      }),
    }));
  }

  async findSuggestionStatus(id: string) {
    const [row] = await this.database
      .select({ status: productGroupSuggestions.status })
      .from(productGroupSuggestions)
      .where(eq(productGroupSuggestions.id, id));
    return row?.status ?? null;
  }

  /** Approves or dismisses a waiting suggestion; false when it was not waiting. */
  async decideSuggestion(id: string, decision: { status: 'approved' | 'dismissed'; by: string; groupId?: string }) {
    const decided = await this.database
      .update(productGroupSuggestions)
      .set({ status: decision.status, decidedBy: decision.by, decidedAt: new Date(), groupId: decision.groupId ?? null })
      .where(and(eq(productGroupSuggestions.id, id), eq(productGroupSuggestions.status, 'pending')))
      .returning({ id: productGroupSuggestions.id });
    return decided.length > 0;
  }

  /** The products named, with the group each already belongs to. */
  async findSkusForGroup(ids: string[]) {
    if (ids.length === 0) return [];
    return this.database
      .select({ id: skus.id, skuCode: skus.skuCode, groupId: skus.groupId })
      .from(skus)
      .where(inArray(skus.id, ids));
  }

  /**
   * The group and its whole list of options, in one transaction. Its current
   * options are released first, so moving "8 mm" and "10 mm" between rows of
   * the list never trips the one-combination-per-group index halfway.
   */
  async saveGroup(input: SaveProductGroup) {
    const id = await this.database.transaction(async (tx) => {
      const values = {
        name: input.name,
        category: input.category,
        brand: input.brand,
        optionNames: input.optionNames,
        isActive: input.isActive,
        updatedAt: new Date(),
      };
      const saved =
        input.id === null
          ? await tx.insert(productGroups).values(values).returning({ id: productGroups.id })
          : await tx
              .update(productGroups)
              .set(values)
              .where(eq(productGroups.id, input.id))
              .returning({ id: productGroups.id });
      const groupId = saved[0]?.id;
      if (groupId === undefined) return null;

      await tx
        .update(skus)
        .set({ groupId: null, optionValues: {}, updatedAt: new Date() })
        .where(eq(skus.groupId, groupId));
      for (const option of input.options) {
        await tx
          .update(skus)
          .set({ groupId, optionValues: option.values, updatedAt: new Date() })
          .where(eq(skus.id, option.skuId));
      }
      return groupId;
    });

    return id === null ? null : this.findGroup(id);
  }

  private async withOptions<T extends { id: string }>(groups: T[]) {
    if (groups.length === 0) return [];
    const rows = await this.database
      .select({
        groupId: skus.groupId,
        skuId: skus.id,
        skuCode: skus.skuCode,
        name: skus.name,
        values: skus.optionValues,
        isActive: skus.isActive,
      })
      .from(skus)
      .where(
        inArray(
          skus.groupId,
          groups.map((group) => group.id),
        ),
      )
      .orderBy(asc(skus.skuCode));

    return groups.map((group) => ({
      ...group,
      options: rows
        .filter((row) => row.groupId === group.id)
        .map(({ groupId: _groupId, ...option }) => option),
    }));
  }
}
