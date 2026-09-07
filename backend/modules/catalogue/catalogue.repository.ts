import { and, asc, eq, ne, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { categories, offers, skus } from './catalogue.schema.js';

export interface SaveProduct {
  id: string | null;
  skuCode: string;
  name: string;
  category: string;
  brand: string;
  specification: string;
  unit: string;
  gstRateBp: number;
  imageUrl: string | null;
  badge: string | null;
  deliveryTime: string | null;
  isQrVerified: boolean;
  isActive: boolean;
}

const PRODUCT_COLUMNS = {
  id: skus.id,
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
};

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

  async findCategory(slug: string) {
    const [row] = await this.database
      .select({ slug: categories.slug, isActive: categories.isActive })
      .from(categories)
      .where(eq(categories.slug, slug));

    return row ?? null;
  }

  /**
   * Every product, with how many sellers are pricing it.
   *
   * The count is here rather than left to the screen because retiring a
   * product takes every live offer on it off sale — that is worth seeing
   * before the decision, not after.
   */
  async listAllProducts() {
    return this.database
      .select({
        ...PRODUCT_COLUMNS,
        offerCount: this.database.$count(
          offers,
          and(eq(offers.skuId, skus.id), eq(offers.isActive, true)),
        ),
      })
      .from(skus)
      .innerJoin(categories, eq(categories.slug, skus.category))
      .orderBy(asc(categories.sortOrder), asc(skus.skuCode));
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

  async saveProduct(input: SaveProduct) {
    const values = {
      skuCode: input.skuCode,
      name: input.name,
      category: input.category,
      brand: input.brand,
      specification: input.specification,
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
}
