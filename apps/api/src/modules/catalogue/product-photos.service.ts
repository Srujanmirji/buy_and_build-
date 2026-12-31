import { BadRequestError, NotFoundError } from '../../platform/http/app-error.js';
import { makePhotoSizes } from '../../platform/storage/photo-sizes.js';
import type { StorageService } from '../../platform/storage/storage.service.js';
import { pictureType, stripImageMetadata } from '../../platform/storage/strip-metadata.js';
import type { CatalogueRepository } from './catalogue.repository.js';
import { parsePhotoTarget, productPhotoKey, productPhotoUrl } from './product-photos.js';

type Repository = Pick<CatalogueRepository, 'findMissingSkuCodes' | 'setProductPhoto'>;
type Storage = Pick<StorageService, 'read' | 'readSized' | 'remove' | 'save' | 'saveSized'>;

const CARD_WIDTH = 480;
const STORED_WIDTH = 1600;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Photos our team puts on products: one photo, on as many products as it shows. */
export class ProductPhotosService {
  constructor(
    private readonly repository: Repository,
    private readonly storage: Storage,
  ) {}

  /**
   * Re-encoded before storing, as ads are: a file that is not a picture is
   * refused, the phone's location goes, and a 4MB photo does not go out on
   * every card. The photo it replaces stays in storage, because another
   * product may still show it.
   */
  async add(query: Record<string, unknown>, bytes: Buffer, contentType: string) {
    const { skuCodes, position } = parsePhotoTarget(query);
    if (!PHOTO_TYPES.includes(contentType)) {
      throw new BadRequestError('FILE_TYPE_NOT_ALLOWED', 'The photo must be a JPEG, PNG or WebP.');
    }
    if (bytes.length === 0) throw new BadRequestError('FILE_EMPTY', 'That file is empty.');
    // Before the picture is decoded or stored: a wrong name costs nothing.
    const missing = await this.repository.findMissingSkuCodes(skuCodes);
    if (missing.length > 0) {
      throw new BadRequestError('PRODUCT_NOT_FOUND', `There is no product with the code ${missing.slice(0, 5).join(', ')}.`);
    }

    // The same check as listing photos, so every photo has the same limits.
    const clean = stripImageMetadata(bytes, pictureType(bytes, contentType));
    const sizes = new Map((await makePhotoSizes(clean)).map((size) => [size.width, size.bytes]));
    const full = sizes.get(STORED_WIDTH);
    const card = sizes.get(CARD_WIDTH);
    if (full === undefined || card === undefined) throw new Error('a photo size was not made');

    const stored = await this.storage.save('products', full, 'image/webp');
    try {
      await this.storage.saveSized(stored.key, CARD_WIDTH, card);
      const url = productPhotoUrl(stored.key);
      return { url, skuCodes: await this.repository.setProductPhoto(skuCodes, position, url) };
    } catch (error) {
      await this.storage.remove(stored.key);
      throw error;
    }
  }

  /** The picture, or its card-sized copy when asked for and there. */
  async file(photoId: string, isCardSize: boolean) {
    const key = productPhotoKey(photoId);
    if (key === null) throw new NotFoundError('PHOTO_NOT_FOUND', 'That photo is not here.');
    const card = isCardSize ? await this.storage.readSized(key, CARD_WIDTH) : null;
    return card ?? this.storage.read(key);
  }
}
