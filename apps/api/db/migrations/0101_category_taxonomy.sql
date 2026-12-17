/*
 * The materials categories, GoBuildMart's way: their sixteen names and order,
 * and their child categories as our sub-categories.
 *
 * The slugs do not change. They are in every sku row, saved baskets and
 * bookmarked URLs, so each of our categories is renamed to the one it matches
 * and keeps its key (plywood becomes "Wooden Materials", tools becomes
 * "Accessories & Equipment"). Ours with no match in their list stay, after
 * the sixteen: kitchen & bath, hardware, laminates & decor, fans &
 * appliances, CCTV & networking, safety.
 *
 * Laminates & decor is one of Wooden Materials' children in their list, so
 * its products move there, into the Laminates sub-category. Its category stays
 * (empty), as categories are retired, never deleted.
 *
 * Every other product keeps its category and has no sub-category until the
 * team approves one (scripts/suggest-subcategories.ts suggests them).
 */
UPDATE "catalogue"."categories" AS c
SET "name" = v.name, "sort_order" = v.sort_order, "is_active" = true, "updated_at" = now()
FROM (VALUES
  ('tools',           'Accessories & Equipment',        10),
  ('aggregates',      'Aggregates',                     20),
  ('cement',          'Cement',                         30),
  ('concrete',        'Concretes',                      40),
  ('electrical',      'Electrical & Lighting',          50),
  ('modular_kitchen', 'Modular Kitchen & Wardrobes',    60),
  ('paints',          'Paints & Finishes',              70),
  ('roofing',         'Roofing & Cladding Solutions',   80),
  ('plumbing',        'Sanitary & Plumbing',            90),
  ('adhesives',       'Special Chemicals & Adhesives', 100),
  ('steel',           'Steel & Metal',                 110),
  ('tiles',           'Tiles',                         120),
  ('walling',         'Walling Solutions',             130),
  ('waterproofing',   'Waterproofing & Insulation',    140),
  ('doors_windows',   'Windows & Doors',               150),
  ('plywood',         'Wooden Materials',              160),
  ('kitchen_bath',    'Kitchen & Bath',                170),
  ('hardware',        'Hardware & Fittings',           180),
  ('laminates_decor', 'Laminates & Decor',             190),
  ('fans_appliances', 'Fans & Home Appliances',        200),
  ('cctv_networking', 'CCTV & Networking',             210),
  ('safety',          'Safety & Workwear',             220)
) AS v(slug, name, sort_order)
WHERE c."slug" = v.slug;
--> statement-breakpoint

INSERT INTO "catalogue"."subcategories" ("slug", "category_slug", "name", "sort_order") VALUES
  ('concrete_mixers_vibrators', 'tools', 'Concrete Mixers & Vibrators', 10),
  ('hand_tools', 'tools', 'Hand Tools (Hammers, Wrenches, Measuring Tape)', 20),
  ('ladders_work_platforms', 'tools', 'Ladders & Work Platforms', 30),
  ('paint_accessories', 'tools', 'Paint Accessories', 40),
  ('power_tools', 'tools', 'Power Tools (Drills, Grinders, Cutters)', 50),
  ('scaffolding_formwork', 'tools', 'Scaffolding & Formwork Materials', 60),

  ('gravel', 'aggregates', 'Gravel', 10),
  ('gypsum_pop', 'aggregates', 'Gypsum & Plaster of Paris', 20),
  ('sand', 'aggregates', 'Sand', 30),

  ('opc', 'cement', 'Ordinary Portland Cement (OPC)', 10),
  ('ppc', 'cement', 'Portland Pozzolana Cement (PPC)', 20),
  ('white_cement', 'cement', 'White Cement', 30),

  ('concrete_pipes', 'concrete', 'Concrete Pipes', 10),
  ('concrete_walls', 'concrete', 'Concrete Walls', 20),
  ('precast_concrete', 'concrete', 'Precast Concrete', 30),
  ('ready_mix_concrete', 'concrete', 'Ready-Mix Concrete (RMC)', 40),

  ('circuit_breakers_dbs', 'electrical', 'Circuit Breakers & Distribution Boards', 10),
  ('led_lights_fixtures', 'electrical', 'LED Lights & Fixtures', 20),
  ('switches_sockets', 'electrical', 'Switches & Sockets', 30),
  ('wires_cables', 'electrical', 'Wires & Cables', 40),

  ('chimneys_hobs', 'modular_kitchen', 'Chimneys & Hobs', 10),
  ('kitchen_hardware_fittings', 'modular_kitchen', 'Hardware & Fittings', 20),
  ('kitchen_cabinets_shutters', 'modular_kitchen', 'Kitchen Cabinets & Shutters', 30),
  ('kitchen_sinks_taps', 'modular_kitchen', 'Kitchen Sinks & Taps', 40),
  ('wardrobes_accessories', 'modular_kitchen', 'Modular Wardrobes & Accessories', 50),

  ('decorative_textures', 'paints', 'Decorative Wall Textures', 10),
  ('exterior_paints', 'paints', 'Exterior Paints', 20),
  ('industrial_coatings', 'paints', 'Industrial & Protective Coatings', 30),
  ('interior_paints', 'paints', 'Interior Paints', 40),
  ('primers_undercoats', 'paints', 'Primers & Undercoats', 50),
  ('wall_putty', 'paints', 'Wall Putty', 60),
  ('wood_coatings_polishes', 'paints', 'Wood Coatings & Polishes', 70),

  ('wall_cladding_panels', 'roofing', 'Wall Cladding Panels', 10),

  ('drainage_waste_fittings', 'plumbing', 'Drainage & Waste Fittings', 10),
  ('faucets_taps', 'plumbing', 'Faucets & Taps', 20),
  ('pipes_fittings', 'plumbing', 'Plumbing Pipes & Fittings', 30),
  ('sanitary_ware', 'plumbing', 'Sanitary Ware', 40),
  ('shower_bath_fittings', 'plumbing', 'Shower & Bath Fittings', 50),
  ('valves_control_fittings', 'plumbing', 'Valves & Control Fittings', 60),

  ('adhesives_bonding', 'adhesives', 'Adhesives & Bonding Solutions', 10),
  ('construction_chemicals', 'adhesives', 'Construction Chemicals', 20),
  ('sealants', 'adhesives', 'Sealants', 30),
  ('tile_adhesives_grouts', 'adhesives', 'Tile Adhesives & Grouts', 40),

  ('mesh_binding', 'steel', 'Mesh & Binding', 10),
  ('structural_steel', 'steel', 'Structural Steel', 20),
  ('tmt_bars', 'steel', 'TMT Bars', 30),

  ('floor_tiles', 'tiles', 'Floor Tiles', 10),
  ('outdoor_parking_tiles', 'tiles', 'Outdoor & Parking Tiles', 20),
  ('wall_tiles', 'tiles', 'Wall Tiles', 30),

  ('bricks_blocks', 'walling', 'Bricks & Blocks', 10),

  ('heat_reflective_coatings', 'waterproofing', 'Heat Reflective Coatings', 10),
  ('liquid_waterproofing', 'waterproofing', 'Liquid Waterproofing Solutions', 20),
  ('waterproofing_solutions', 'waterproofing', 'Waterproofing Solutions', 30),

  ('doors', 'doors_windows', 'Doors', 10),
  ('door_window_hardware', 'doors_windows', 'Hardware & Accessories', 20),
  ('windows', 'doors_windows', 'Windows', 30),

  ('boards', 'plywood', 'Boards', 10),
  ('laminates', 'plywood', 'Laminates', 20),
  ('plywood_sheets', 'plywood', 'Plywood', 30),
  ('timber_hardwood', 'plywood', 'Timber & Hard Wood', 40),
  ('veneer', 'plywood', 'Veneer', 50)
ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint

-- Laminates & decor is a child of Wooden Materials now.
UPDATE "catalogue"."skus"
SET "category" = 'plywood', "subcategory" = 'laminates', "updated_at" = now()
WHERE "category" = 'laminates_decor';
--> statement-breakpoint

-- A product with options in laminates & decor moves with its options.
UPDATE "catalogue"."product_groups"
SET "category" = 'plywood', "updated_at" = now()
WHERE "category" = 'laminates_decor';
