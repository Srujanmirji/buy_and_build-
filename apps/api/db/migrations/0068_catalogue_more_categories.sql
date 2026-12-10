/*
 * More catalogue categories, additive only.
 *
 * The first eight (0019) stay exactly as they are: their slugs are in saved
 * baskets, bookmarked URLs and every sku row. These are the shelves the
 * marketplace was missing, merged from the reference category lists so that a
 * trade appears once. Where the lists split one trade across several names the
 * wider name was kept and the rest became tile hints on the page:
 *
 *   lighting, conduits, switches   -> electrical (already there)
 *   CPVC pipes, tanks, wash basin,
 *   sanitaryware, CP fittings      -> plumbing (already there)
 *   door, cabinet, wardrobe, bed,
 *   nails and screws hardware      -> hardware (already there)
 *   boards, prelam, MDF, HDHMR     -> plywood (already there)
 *   painting, finishes             -> paints (already there)
 *
 * "Wholesale" is a way of buying, not a trade, so it is not a category.
 *
 * Order is in tens, continuing after kitchen_bath at 80, so the admin can
 * still slot one between two. ON CONFLICT DO NOTHING keeps an admin's rename
 * or reordering of a slug that already exists.
 */
INSERT INTO "catalogue"."categories" ("slug", "name", "sort_order") VALUES
  ('tiles',            'Tiles & stone',                 90),
  ('waterproofing',    'Waterproofing & insulation',   100),
  ('adhesives',        'Adhesives, sealants & chemicals', 110),
  ('walling',          'Bricks, blocks & walling',     120),
  ('aggregates',       'Sand & aggregates',            130),
  ('concrete',         'Concrete & precast',           140),
  ('roofing',          'Roofing & cladding',           150),
  ('doors_windows',    'Doors & windows',              160),
  ('modular_kitchen',  'Modular kitchen & wardrobes',  170),
  ('laminates_decor',  'Laminates & decor',            180),
  ('fans_appliances',  'Fans & home appliances',       190),
  ('cctv_networking',  'CCTV & networking',            200),
  ('tools',            'Power & hand tools',           210),
  ('safety',           'Safety & workwear',            220)
ON CONFLICT ("slug") DO NOTHING;
