import type { PhotoSource } from '@/features/ui/Photo';

/**
 * The design's own photo of each trade, cut to the frames it draws. They show
 * the trade, never the business beside them: the API has no photo of a
 * business, so nothing may call one of these its photo.
 */
interface TradePhotos {
  /** The three heroes: Services' Home (412 x 620), a business (640) and Interest sent (560). */
  home: PhotoSource;
  page: PhotoSource;
  sent: PhotoSource;
  /** First result of a search, 372 x 340. */
  wide: PhotoSource;
  /** "Find by trade". */
  tile: PhotoSource;
  /** Small squares in a list, taken in turn. */
  rows: readonly [PhotoSource, ...PhotoSource[]];
  /** The square in Interests. */
  interest: PhotoSource;
}

const PHOTOS: Readonly<Record<string, TradePhotos>> = {
  electricians: {
    home: require('../../../assets/trades/electrician-home.jpg'),
    page: require('../../../assets/trades/electrician-page.jpg'),
    sent: require('../../../assets/trades/electrician-sent.jpg'),
    wide: require('../../../assets/trades/electrician-wide.jpg'),
    tile: require('../../../assets/trades/electrician-tile.jpg'),
    rows: [require('../../../assets/trades/electrician-row.jpg'), require('../../../assets/trades/electrician-row-2.jpg')],
    interest: require('../../../assets/trades/electrician-row.jpg'),
  },
  contractors: {
    home: require('../../../assets/trades/contractor-home.jpg'),
    page: require('../../../assets/trades/contractor-page.jpg'),
    sent: require('../../../assets/trades/contractor-sent.jpg'),
    wide: require('../../../assets/trades/contractor-wide.jpg'),
    tile: require('../../../assets/trades/contractor-tile.jpg'),
    rows: [
      require('../../../assets/trades/contractor-row.jpg'),
      require('../../../assets/trades/contractor-row-2.jpg'),
      require('../../../assets/trades/contractor-row-3.jpg'),
    ],
    interest: require('../../../assets/trades/contractor-row-portrait.jpg'),
  },
  architects: {
    home: require('../../../assets/trades/architect-home.jpg'),
    page: require('../../../assets/trades/architect-page.jpg'),
    sent: require('../../../assets/trades/architect-sent.jpg'),
    wide: require('../../../assets/trades/architect-wide.jpg'),
    tile: require('../../../assets/trades/architect-tile.jpg'),
    rows: [require('../../../assets/trades/architect-row.jpg'), require('../../../assets/trades/architect-row-2.jpg')],
    interest: require('../../../assets/trades/architect-row.jpg'),
  },
  plumbers: {
    // The design's only plumber is 416 wide: too small to fill a screen.
    home: null,
    page: null,
    sent: null,
    wide: require('../../../assets/trades/plumber-wide.jpg'),
    tile: require('../../../assets/trades/plumber-tile.jpg'),
    rows: [require('../../../assets/trades/plumber-row.jpg')],
    interest: require('../../../assets/trades/plumber-row.jpg'),
  },
};

/** Null for a trade our team added that has no photo yet: the no-photo box is drawn. */
export function tradePhoto(trade: string, frame: Exclude<keyof TradePhotos, 'rows'>): PhotoSource {
  return PHOTOS[trade]?.[frame] ?? null;
}

/** `index` is the row's place in its list, so neighbours of one trade differ. */
export function tradeRowPhoto(trade: string, index: number): PhotoSource {
  const rows = PHOTOS[trade]?.rows;
  return rows?.[index % rows.length] ?? null;
}
