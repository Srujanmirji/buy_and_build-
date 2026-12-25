import { BadRequestError, ConflictError, NotFoundError } from '../../platform/http/app-error.js';
import type { CatalogueRepository, ProductFilter } from './catalogue.repository.js';
import { suggestGroups } from './group-suggestions.js';
import { suggestSubcategory } from './subcategory-rules.js';
import { suggestType } from './type-rules.js';
import { parseDescription, parseDetailRows, parseFeatures, parseHsnCode, parseImages, parseSpecs } from './product-details.js';
import { parseNewProducts } from './product-import.js';
import { isProductPhotoUrl } from './product-photos.js';
import { parseOptionNames, parseOptions } from './product-groups.js';
import { assertCleanText } from '../../platform/content/word-filter.js';

type Repository = Pick<
  CatalogueRepository,
  | 'findBySkuCode'
  | 'findProductImageUrl'
  | 'findCategory'
  | 'listActiveCategories'
  | 'listAllCategories'
  | 'listBrands'
  | 'findBrand'
  | 'saveBrand'
  | 'mergeBrands'
  | 'listProducts'
  | 'countProductsNeedingAttention'
  | 'setGstForProducts'
  | 'saveCategory'
  | 'listSubcategories'
  | 'listProductsForSubcategorySuggestions'
  | 'addSubcategorySuggestions'
  | 'listPendingSubcategorySuggestions'
  | 'decideSubcategorySuggestions'
  | 'findSubcategory'
  | 'saveSubcategory'
  | 'saveProduct'
  | 'listProductDetails'
  | 'setProductDetails'
  | 'importProducts'
  | 'setProductsActive'
  | 'findMissingSkuCodes'
  | 'listGroups'
  | 'findGroup'
  | 'findSkusForGroup'
  | 'saveGroup'
  | 'listUngroupedProducts'
  | 'addGroupSuggestions'
  | 'listPendingSuggestions'
  | 'findSuggestionStatus'
  | 'decideSuggestion'
>;

const MAX_PAGE_SIZE = 200;
const DEFAULT_PAGE_SIZE = 50;

/** A query string is whatever somebody typed. Nothing here trusts its shape. */
function toFilter(query: Record<string, unknown>): ProductFilter {
  const status = query.status;
  const needs = query.needs;
  const asPositiveInt = (value: unknown, fallback: number, max: number) => {
    const n = Number.parseInt(String(value ?? ''), 10);
    return Number.isInteger(n) && n >= 1 ? Math.min(n, max) : fallback;
  };

  return {
    q: text(query.q).slice(0, 120),
    category: text(query.category) === '' ? null : text(query.category),
    status: status === 'active' || status === 'retired' ? status : 'all',
    needs: needs === 'brand' || needs === 'gst' ? needs : null,
    page: asPositiveInt(query.page, 1, 100_000),
    limit: asPositiveInt(query.limit, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE),
  };
}

/** Trimmed, or nothing. An empty string is not an answer. */
function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function optionalText(value: unknown): string | null {
  const trimmed = text(value);
  return trimmed === '' ? null : trimmed;
}

/**
 * The product list, which the platform owns.
 *
 * Sellers price these; they cannot create one. That rule is enforced in the
 * seller service, and this is the other half of it — the only door through
 * which a product comes into existence at all. Before this module had a
 * service, there was no door: the twelve seeded materials were inserted by
 * hand and nothing in the codebase could add a thirteenth.
 */
export class CatalogueService {
  constructor(private readonly repository: Repository) {}

  /** The category menu a buyer sees. */
  async categories() {
    return this.repository.listActiveCategories();
  }

  /** Everything, retired included — an admin has to be able to bring one back. */
  async allCategories() {
    return this.repository.listAllCategories();
  }

  /**
   * Adds a category or changes one that exists.
   *
   * The slug is permanent because products are stored against it: renaming a
   * slug would orphan every product in it, so the display name is what
   * changes and the slug is set once.
   */
  async saveCategory(input: unknown) {
    const body = (input ?? {}) as Record<string, unknown>;
    const slug = text(body.slug).toLowerCase();
    const name = text(body.name);

    if (!/^[a-z0-9_]{2,40}$/.test(slug)) {
      throw new BadRequestError(
        'INVALID_SLUG',
        'A category key is 2 to 40 characters of lowercase letters, numbers and underscores.',
      );
    }
    if (name.length < 2 || name.length > 60) {
      throw new BadRequestError('INVALID_NAME', 'A category needs a name people will read.');
    }

    const sortOrder =
      typeof body.sortOrder === 'number' && Number.isInteger(body.sortOrder)
        ? body.sortOrder
        : 0;

    const saved = await this.repository.saveCategory({
      slug,
      name,
      sortOrder,
      isActive: body.isActive !== false,
    });
    if (saved === null) throw new NotFoundError('CATEGORY_NOT_SAVED', 'Could not save it.');

    return saved;
  }

  /**
   * Looks through every product with no sub-category for the one its name
   * points to (subcategory-rules.ts), and every product in one for its type
   * (type-rules.ts). With `commit`, records the ones the team has not seen. No
   * product changes here; approving one does.
   */
  async findSubcategorySuggestions({ commit }: { commit: boolean }) {
    const products = await this.repository.listProductsForSubcategorySuggestions();
    const suggestions = products.flatMap((product) => {
      const about = { ...product, specification: product.specification ?? '' };
      const match = product.subcategory === null ? suggestSubcategory(about) : suggestType(about, product.subcategory);
      return match ? [{ ...match, skuId: product.id }] : [];
    });
    const added = commit ? await this.repository.addSubcategorySuggestions(suggestions) : 0;
    return { products: products.length, suggestions, added };
  }

  /** Waiting sub-category suggestions, a page at a time. */
  async subcategorySuggestions(query: Record<string, unknown>) {
    const page = Math.max(1, Math.trunc(Number(query.page)) || 1);
    const limit = Math.min(200, Math.max(1, Math.trunc(Number(query.limit)) || 100));
    const category = typeof query.category === 'string' && /^[a-z0-9_]{1,40}$/.test(query.category) ? query.category : null;
    const { items, total } = await this.repository.listPendingSubcategorySuggestions({ category, page, limit });
    return { items, total, page, limit };
  }

  /** Approves or dismisses up to 200 waiting suggestions at once. */
  async decideSubcategorySuggestions(input: unknown, actorId: string) {
    const body = (input ?? {}) as Record<string, unknown>;
    const ids = Array.isArray(body.ids) ? body.ids : [];
    const isUuid = (value: unknown): value is string =>
      typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
    if (ids.length === 0 || ids.length > 200 || !ids.every(isUuid)) {
      throw new BadRequestError('INVALID_IDS', 'Send 1 to 200 suggestion ids.');
    }
    if (body.decision !== 'approve' && body.decision !== 'dismiss') {
      throw new BadRequestError('INVALID_DECISION', 'The decision is approve or dismiss.');
    }
    const decided = await this.repository.decideSubcategorySuggestions(
      ids,
      body.decision === 'approve' ? 'approved' : 'dismissed',
      actorId,
    );
    return { decided };
  }

  /** Every sub-category and type, with how many products are in each. */
  async subcategories() {
    return this.repository.listSubcategories();
  }

  /**
   * Adds a sub-category inside a category (OPC in Cement), or with
   * `parentSlug` a type inside a sub-category (OPC 53 Grade in OPC); or
   * renames, reorders or retires one. Where it sits cannot change once it is
   * made, and a type cannot hold types of its own.
   */
  async saveSubcategory(input: unknown) {
    const body = (input ?? {}) as Record<string, unknown>;
    const slug = text(body.slug).toLowerCase();
    const name = text(body.name);
    const categorySlug = text(body.categorySlug).toLowerCase();

    if (!/^[a-z0-9_]{2,40}$/.test(slug)) {
      throw new BadRequestError(
        'INVALID_SLUG',
        'A sub-category key is 2 to 40 characters of lowercase letters, numbers and underscores.',
      );
    }
    if (name.length < 2 || name.length > 60) {
      throw new BadRequestError('INVALID_NAME', 'A sub-category needs a name people will read.');
    }
    if ((await this.repository.findCategory(categorySlug)) === null) {
      throw new BadRequestError('CATEGORY_NOT_FOUND', `There is no category "${categorySlug}".`);
    }
    const existing = await this.repository.findSubcategory(slug);
    if (existing !== null && existing.categorySlug !== categorySlug) {
      throw new ConflictError(
        'SUBCATEGORY_IN_OTHER_CATEGORY',
        `"${slug}" is already a sub-category of ${existing.categorySlug}. Make a new one instead of moving it.`,
      );
    }
    // Left out on a change, it keeps the parent it was made with.
    const parentSlug =
      body.parentSlug === undefined ? (existing?.parentSlug ?? null) : text(body.parentSlug).toLowerCase() || null;
    if (existing !== null && existing.parentSlug !== parentSlug) {
      throw new ConflictError('SUBCATEGORY_IN_OTHER_PARENT', `"${slug}" already exists somewhere else. Make a new one instead of moving it.`);
    }
    if (existing === null && parentSlug !== null) {
      const parent = await this.repository.findSubcategory(parentSlug);
      if (parent === null || parent.parentSlug !== null || parent.categorySlug !== categorySlug) {
        throw new BadRequestError('PARENT_NOT_FOUND', `"${parentSlug}" is not a sub-category of ${categorySlug}.`);
      }
    }

    const sortOrder = typeof body.sortOrder === 'number' && Number.isInteger(body.sortOrder) ? body.sortOrder : 0;
    const saved = await this.repository.saveSubcategory({
      slug,
      categorySlug,
      parentSlug,
      name,
      sortOrder,
      isActive: body.isActive !== false,
    });
    if (saved === null) throw new NotFoundError('SUBCATEGORY_NOT_SAVED', 'Could not save it.');
    return saved;
  }

  /** Every brand, with how many products carry it. */
  async brands() {
    return this.repository.listBrands();
  }

  /**
   * Renames a brand or retires it.
   *
   * The slug is never changed. Products reference it, and a URL somebody
   * bookmarked references it too — the display name is the part that was wrong,
   * and that is the part this fixes.
   */
  async saveBrand(input: unknown) {
    const body = (input ?? {}) as Record<string, unknown>;
    const slug = text(body.slug);
    const name = text(body.name);

    if (!/^[a-z0-9_]{2,60}$/.test(slug)) {
      throw new BadRequestError('BRAND_SLUG_INVALID', 'A brand key is lowercase letters, numbers and underscores.');
    }
    if (name.length < 1 || name.length > 80) {
      throw new BadRequestError('BRAND_NAME_INVALID', 'A brand name is between 1 and 80 characters.');
    }

    return this.repository.saveBrand({
      slug,
      name,
      sortOrder: Number.isInteger(Number(body.sortOrder)) ? Number(body.sortOrder) : 0,
      isActive: body.isActive !== false,
    });
  }

  /**
   * Folds one brand into another.
   *
   * The reason this exists: an import put JSW under six spellings, so
   * twenty-nine products sat on six pages and a buyer browsing by brand found
   * a sixth of the range each time. Which of those are really one brand is a
   * judgement — JSW Steel and JSW Cement are different businesses to a buyer —
   * so a person decides and this carries it out.
   */
  async mergeBrands(input: unknown) {
    const body = (input ?? {}) as Record<string, unknown>;
    const from = text(body.from);
    const into = text(body.into);

    if (from === '' || into === '') {
      throw new BadRequestError('BRAND_MERGE_INCOMPLETE', 'Name both brands.');
    }
    if (from === into) {
      throw new BadRequestError('BRAND_MERGE_SAME', 'A brand cannot be merged into itself.');
    }

    const [source, target] = await Promise.all([
      this.repository.findBrand(from),
      this.repository.findBrand(into),
    ]);
    if (source === null) throw new NotFoundError('BRAND_NOT_FOUND', `No brand "${from}".`);
    if (target === null) throw new NotFoundError('BRAND_NOT_FOUND', `No brand "${into}".`);

    const { moved } = await this.repository.mergeBrands(from, into);

    return { moved, into: target.name };
  }

  /**
   * One page of products, plus how much unfinished work is left overall.
   *
   * The two counts come from the whole catalogue rather than the page, because
   * a badge that counts what is on screen tells somebody they are nearly done
   * when they have five hundred rows to go.
   */
  async products(query: Record<string, unknown>) {
    const filter = toFilter(query);
    const [page, attention] = await Promise.all([
      this.repository.listProducts(filter),
      this.repository.countProductsNeedingAttention(),
    ]);

    return {
      items: page.items,
      total: page.total,
      page: filter.page,
      limit: filter.limit,
      ...attention,
    };
  }

  /**
   * Sets one GST rate across a category or a named set of products.
   *
   * Refuses an unscoped call. "Every product" is one wrong click from taxing
   * the whole catalogue at the wrong rate, and nothing on the screen undoes
   * that.
   */
  async setGst(input: unknown) {
    const body = (input ?? {}) as Record<string, unknown>;
    const gstRateBp = Number(body.gstRateBp);

    if (!Number.isInteger(gstRateBp) || gstRateBp < 0 || gstRateBp > 10_000) {
      throw new BadRequestError('GST_RATE_INVALID', 'GST must be between 0 and 100 percent.');
    }

    const category = text(body.category);
    const ids = Array.isArray(body.ids) ? body.ids.filter((id): id is string => typeof id === 'string') : [];

    if (category === '' && ids.length === 0) {
      throw new BadRequestError(
        'GST_SCOPE_REQUIRED',
        'Choose a category or select products first.',
      );
    }
    if (category !== '' && ids.length > 0) {
      throw new BadRequestError('GST_SCOPE_AMBIGUOUS', 'Choose a category or products, not both.');
    }
    if (ids.length > 500) {
      throw new BadRequestError('GST_TOO_MANY', 'Five hundred products at a time.');
    }

    if (category !== '') {
      const known = await this.repository.findCategory(category);
      if (known === null) throw new NotFoundError('CATEGORY_NOT_FOUND', 'No such category.');
    }

    const updated = await this.repository.setGstForProducts(
      gstRateBp,
      category !== '' ? { category } : { ids },
    );

    return { updated };
  }

  /**
   * Adds a product or changes one that exists.
   *
   * A product is never deleted, only retired. Orders reference it, and an
   * invoice from March must go on naming what was actually bought — the same
   * reason every order line already snapshots its own price and tax rate.
   */
  async saveProduct(input: unknown) {
    const body = (input ?? {}) as Record<string, unknown>;
    const id = typeof body.id === 'string' && body.id !== '' ? body.id : null;

    const skuCode = text(body.skuCode).toLowerCase();
    if (!/^[a-z0-9][a-z0-9_-]{1,39}$/.test(skuCode)) {
      throw new BadRequestError(
        'INVALID_SKU_CODE',
        'A product code is 2 to 40 characters of letters, numbers, dashes and underscores.',
      );
    }

    /**
     * Refused rather than allowed to collide. The code is how a person finds a
     * product, and two products answering to one code makes every later
     * conversation about "mat-101" ambiguous.
     */
    const clash = await this.repository.findBySkuCode(skuCode, id);
    if (clash !== null) {
      throw new ConflictError('SKU_CODE_TAKEN', `Another product already uses ${skuCode}.`);
    }

    const name = text(body.name);
    if (name.length < 3) throw new BadRequestError('INVALID_NAME', 'Give the product a name.');
    assertCleanText({
      name,
      specification: text(body.specification),
      badge: text(body.badge),
      deliveryTime: text(body.deliveryTime),
    });

    /**
     * The brand's slug, checked against the list.
     *
     * Free text is what split JSW across six pages in the first place. A brand
     * that does not exist is refused with its name rather than left to the
     * foreign key, which would surface as a raw database error on a screen
     * where somebody is only trying to add a product.
     */
    const brand = text(body.brand).toLowerCase();
    if (brand === '') throw new BadRequestError('INVALID_BRAND', 'Say who makes it.');

    const knownBrand = await this.repository.findBrand(brand);
    if (knownBrand === null) {
      throw new BadRequestError(
        'BRAND_NOT_FOUND',
        `There is no brand "${brand}". Add it on the Brands tab first.`,
      );
    }

    const unit = text(body.unit);
    if (unit === '') {
      throw new BadRequestError('INVALID_UNIT', 'Say how it is sold — bag, kg, sheet.');
    }

    const category = text(body.category).toLowerCase();
    const found = await this.repository.findCategory(category);
    if (found === null) {
      throw new BadRequestError('CATEGORY_NOT_FOUND', `There is no category "${category}".`);
    }

    // A sub-category only inside the product's own category: Cement's OPC
    // cannot hold a tile. Null or empty takes it out of any.
    let subcategory: string | null | undefined;
    if (body.subcategory === undefined) {
      subcategory = id === null ? null : undefined;
    } else if (body.subcategory === null || text(body.subcategory) === '') {
      subcategory = null;
    } else {
      const wanted = text(body.subcategory).toLowerCase();
      const sub = await this.repository.findSubcategory(wanted);
      if (sub === null) {
        throw new BadRequestError('SUBCATEGORY_NOT_FOUND', `There is no sub-category "${wanted}".`);
      }
      if (sub.categorySlug !== category || sub.parentSlug !== null) {
        throw new BadRequestError('SUBCATEGORY_NOT_IN_CATEGORY', `"${wanted}" is not a sub-category of ${category}.`);
      }
      subcategory = wanted;
    }

    // A type only inside its own sub-category, which it sets when none is named.
    let productType: string | null | undefined;
    if (body.productType === undefined) {
      productType = id === null ? null : undefined;
    } else if (body.productType === null || text(body.productType) === '') {
      productType = null;
    } else {
      const wanted = text(body.productType).toLowerCase();
      const type = await this.repository.findSubcategory(wanted);
      if (type === null || type.parentSlug === null) {
        throw new BadRequestError('TYPE_NOT_FOUND', `There is no type "${wanted}".`);
      }
      if (body.subcategory === undefined) subcategory = type.parentSlug;
      if (type.categorySlug !== category || type.parentSlug !== subcategory) {
        throw new BadRequestError('TYPE_NOT_IN_SUBCATEGORY', `"${wanted}" is not a type of ${subcategory ?? 'this product’s sub-category'}.`);
      }
      productType = wanted;
    }

    /**
     * GST is a property of the goods, which is why it lives on the product and
     * not on a seller's offer: cement is taxed at 28% and steel at 18%
     * whoever sells them, and a seller must not be able to undercut a rival by
     * declaring a lower rate.
     */
    const gstRateBp = body.gstRateBp;
    if (
      typeof gstRateBp !== 'number' ||
      !Number.isInteger(gstRateBp) ||
      gstRateBp < 0 ||
      gstRateBp > 10_000
    ) {
      throw new BadRequestError(
        'INVALID_GST_RATE',
        'GST is whole basis points between 0 and 10000 — 2800 is 28%.',
      );
    }

    /**
     * An absolute URL or nothing. The seeded twelve store site-relative paths,
     * which resolve on the website and are simply broken in the app — so a new
     * product is not allowed to add another one. An edit may send back the path
     * its own row already stores, because the console sends it with every save.
     */
    const imageUrl = optionalText(body.imageUrl);
    if (imageUrl !== null && !/^https?:\/\//i.test(imageUrl) && !isProductPhotoUrl(imageUrl)) {
      const stored = id === null ? null : await this.repository.findProductImageUrl(id);
      if (stored?.imageUrl !== imageUrl) {
        throw new BadRequestError(
          'INVALID_IMAGE_URL',
          'An image address has to start with https:// — a path like /cement.jpg only works on the website.',
        );
      }
    }

    // On an edit, a field the request leaves out keeps what is stored. The
    // console has no inputs for badge, delivery time or the QR mark, so reading
    // "absent" as "empty" wiped all three whenever anything else was saved.
    const keep = (key: string) => id !== null && body[key] === undefined;

    // Checked before anything is written; on an edit, left out means kept.
    const specs = keep('specs') || (id === null && body.specs === undefined) ? undefined : parseSpecs(body.specs);
    const description =
      keep('description') || (id === null && body.description === undefined) ? undefined : parseDescription(body.description);
    const features =
      keep('features') || (id === null && body.features === undefined) ? undefined : parseFeatures(body.features);
    const images =
      keep('images') || (id === null && body.images === undefined) ? undefined : parseImages(body.images);
    const hsnCode = keep('hsnCode') ? undefined : parseHsnCode(body.hsnCode);

    const saved = await this.repository.saveProduct({
      id,
      skuCode,
      name,
      category,
      brand,
      specification: keep('specification') ? undefined : text(body.specification),
      specs,
      description,
      features,
      images,
      hsnCode,
      subcategory,
      productType,
      unit,
      gstRateBp,
      imageUrl: keep('imageUrl') ? undefined : imageUrl,
      badge: keep('badge') ? undefined : optionalText(body.badge),
      deliveryTime: keep('deliveryTime') ? undefined : optionalText(body.deliveryTime),
      isQrVerified: keep('isQrVerified') ? undefined : body.isQrVerified === true,
      isActive: keep('isActive') ? undefined : body.isActive !== false,
    });

    if (saved === null) throw new NotFoundError('PRODUCT_NOT_FOUND', 'No such product.');

    return saved;
  }

  /** Every product on sale with its details: what the details sheet is made from. */
  async productDetails() {
    return { items: await this.repository.listProductDetails() };
  }

  /**
   * Descriptions, key features, specifications and HSN codes for up to 100
   * products, from the sheet. All of them or none: a sheet half applied is a
   * sheet nobody can safely upload again.
   */
  async setProductDetails(input: unknown) {
    const rows = parseDetailRows(((input ?? {}) as Record<string, unknown>).items);
    const missing = await this.repository.findMissingSkuCodes(rows.map((row) => row.skuCode));
    if (missing.length > 0) {
      throw new BadRequestError('PRODUCT_NOT_FOUND', `There is no product with the code ${missing.slice(0, 5).join(', ')}.`);
    }
    return { updated: await this.repository.setProductDetails(rows) };
  }

  /**
   * Adds up to 100 new products from a sheet, on sale at once. A brand or a
   * product with options that does not exist yet is made on the way. One whose
   * code is already taken is left exactly as it is and reported, so a sheet
   * can be uploaded again after a failure.
   */
  async importProducts(input: unknown) {
    const [allCategories, shelves] = await Promise.all([
      this.repository.listAllCategories(),
      this.repository.listSubcategories(),
    ]);
    const rows = parseNewProducts(
      ((input ?? {}) as Record<string, unknown>).items,
      new Set(allCategories.map((category) => category.slug)),
      new Map(shelves.map((shelf) => [shelf.slug, shelf])),
    );
    return this.repository.importProducts(rows);
  }

  /**
   * Takes products off the site or puts them back: the ones picked, or a whole
   * brand. Never "everything", as with GST.
   */
  async setProductsActive(input: unknown) {
    const body = (input ?? {}) as Record<string, unknown>;
    if (typeof body.isActive !== 'boolean') {
      throw new BadRequestError('INVALID_REQUEST_BODY', 'Say whether the products are on sale.');
    }
    const brand = text(body.brand);
    if (brand !== '') {
      if ((await this.repository.findBrand(brand)) === null) {
        throw new BadRequestError('BRAND_NOT_FOUND', `There is no brand "${brand}".`);
      }
      return { updated: await this.repository.setProductsActive(body.isActive, { brand }) };
    }
    const ids = Array.isArray(body.ids) ? body.ids : [];
    const isUuid = (value: unknown): value is string =>
      typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
    if (ids.length === 0 || ids.length > 200 || !ids.every(isUuid)) {
      throw new BadRequestError('INVALID_IDS', 'Pick a brand, or 1 to 200 products.');
    }
    return { updated: await this.repository.setProductsActive(body.isActive, { ids }) };
  }

  /** Products with options, for the admin. */
  async productGroups(query: Record<string, unknown>) {
    return { items: await this.repository.listGroups(text(query.q).slice(0, 120)) };
  }

  /**
   * Creates or changes a product with options, with its whole list of options.
   *
   * Every option is an existing product, so its code, specifications, GST and
   * every seller's price stay as they are. A product already an option of
   * another one is refused with its code: taking it over silently would empty
   * a picker somebody else set up.
   */
  async saveProductGroup(input: unknown, actorId?: string) {
    const body = (input ?? {}) as Record<string, unknown>;
    const id = typeof body.id === 'string' && body.id !== '' ? body.id : null;

    // Saved from a suggestion: that suggestion is approved with it, once.
    const suggestionId = typeof body.suggestionId === 'string' && body.suggestionId !== '' ? body.suggestionId : null;
    if (suggestionId !== null) await this.requirePendingSuggestion(suggestionId);

    const name = text(body.name).replace(/\s+/g, ' ');
    if (name.length < 3 || name.length > 200) {
      throw new BadRequestError('INVALID_NAME', 'Give the product a name, 3 to 200 characters.');
    }
    assertCleanText({ name });

    const brand = text(body.brand).toLowerCase();
    if ((await this.repository.findBrand(brand)) === null) {
      throw new BadRequestError('BRAND_NOT_FOUND', `There is no brand "${brand}". Add it on the Brands tab first.`);
    }
    const category = text(body.category).toLowerCase();
    if ((await this.repository.findCategory(category)) === null) {
      throw new BadRequestError('CATEGORY_NOT_FOUND', `There is no category "${category}".`);
    }

    const optionNames = parseOptionNames(body.optionNames);
    const options = parseOptions(body.options, optionNames);

    if (id !== null && (await this.repository.findGroup(id)) === null) {
      throw new NotFoundError('PRODUCT_GROUP_NOT_FOUND', 'No such product with options.');
    }

    const found = await this.repository.findSkusForGroup(options.map((option) => option.skuId));
    if (found.length !== options.length) {
      throw new BadRequestError('SKU_NOT_FOUND', 'One of the options is not a product in the catalogue.');
    }
    const elsewhere = found.find((sku) => sku.groupId !== null && sku.groupId !== id);
    if (elsewhere) {
      throw new ConflictError(
        'SKU_IN_OTHER_GROUP',
        `${elsewhere.skuCode} is already an option of another product. Remove it there first.`,
      );
    }

    const saved = await this.repository.saveGroup({
      id,
      name,
      category,
      brand,
      optionNames,
      isActive: body.isActive !== false,
      options,
    });
    if (saved === null) throw new NotFoundError('PRODUCT_GROUP_NOT_FOUND', 'No such product with options.');
    if (suggestionId !== null && actorId !== undefined) {
      await this.repository.decideSuggestion(suggestionId, { status: 'approved', by: actorId, groupId: saved.id });
    }
    return saved;
  }

  /**
   * Looks through every product not yet an option of anything for ones that
   * look like sizes or grades of one product (group-suggestions.ts), and,
   * with `commit`, records the ones the team has not seen for review.
   * Nothing about a product changes here; only approving one in the admin does.
   */
  async findGroupSuggestions({ commit }: { commit: boolean }) {
    const products = await this.repository.listUngroupedProducts();
    const suggestions = suggestGroups(products.map((product) => ({ ...product, specification: product.specification ?? '' })));
    const added = commit ? await this.repository.addGroupSuggestions(suggestions) : 0;
    return { suggestions, added };
  }

  /**
   * Suggestions waiting for the team. An option whose product has since been
   * put in a group by hand says so, so approving cannot quietly take it over.
   */
  async productGroupSuggestions() {
    const rows = await this.repository.listPendingSuggestions();
    return {
      items: rows.map((row) => ({
        id: row.id,
        name: row.name,
        category: row.category,
        categoryName: row.categoryName,
        brand: row.brand,
        optionNames: row.optionNames,
        createdAt: row.createdAt.toISOString(),
        options: row.options.map((option) => ({
          skuId: option.skuId,
          skuCode: option.skuCode,
          name: option.name,
          values: option.values,
          isGrouped: option.groupId !== null,
        })),
      })),
    };
  }

  async dismissProductGroupSuggestion(id: string, actorId: string) {
    await this.requirePendingSuggestion(id);
    await this.repository.decideSuggestion(id, { status: 'dismissed', by: actorId });
  }

  private async requirePendingSuggestion(id: string) {
    const status = await this.repository.findSuggestionStatus(id);
    if (status === null) throw new NotFoundError('SUGGESTION_NOT_FOUND', 'No such suggestion.');
    if (status !== 'pending') {
      throw new ConflictError('SUGGESTION_DECIDED', `This suggestion was already ${status}.`);
    }
  }
}
