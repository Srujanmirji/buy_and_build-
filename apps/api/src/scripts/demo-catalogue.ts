/**
 * The dummy catalogue for showing the site before real sellers list: two
 * invented products in every sub-category and in each category that has none,
 * and eight invented sellers. Names, brands, prices and sellers are all made up.
 *
 * Loaded by seed-demo.ts and taken off again by remove-demo.ts. Everything here
 * is marked so it can be found and removed exactly:
 *  - product codes start DEMO- and brand slugs start demo_;
 *  - each seller's account number is +91 50000000NN, which sign-in refuses
 *    (it takes only Indian mobiles, starting 6-9), so nobody can ever log in
 *    as a dummy seller and no real phone is ever reached;
 *  - application references start DEMO-SELLER-, left as drafts so they never
 *    reach the KYC queue.
 */

/** [name, brand, unit, price in paise before GST, GST in basis points] */
export type DemoProduct = readonly [name: string, brand: string, unit: string, pricePaise: number, gstRateBp: number];

export const DEMO_SKU_PREFIX = 'DEMO-';
export const DEMO_BRAND_PREFIX = 'demo_';
export const DEMO_PHONE_PREFIX = '+9150000000';
export const DEMO_APPLICATION_PREFIX = 'DEMO-SELLER-';

export const DEMO_SELLERS: readonly string[] = [
  'Sri Basaveshwar Traders (Demo)',
  'Hubli Building Mart (Demo)',
  'Dharwad Cement Depot (Demo)',
  'Navanagar Hardware & Electricals (Demo)',
  'Kittur Plywood House (Demo)',
  'Gokul Road Steel & Cement (Demo)',
  'Vidyanagar Paints & Hardware (Demo)',
  'Unkal Sanitary Centre (Demo)',
];

/** Keyed by sub-category; the category comes from the sub-category. */
export const DEMO_PRODUCTS: Record<string, readonly DemoProduct[]> = {
  concrete_mixers_vibrators: [['Half Bag Concrete Mixer Machine', 'SiteKing', 'piece', 4500000, 1800], ['Needle Vibrator 40mm', 'SiteKing', 'piece', 1250000, 1800]],
  hand_tools: [['Claw Hammer 16oz', 'ToolMate', 'piece', 45000, 1800], ['Measuring Tape 5m', 'ToolMate', 'piece', 22000, 1800]],
  ladders_work_platforms: [['Aluminium Ladder 8 Step', 'ClimbSafe', 'piece', 650000, 1800], ['Folding Work Platform 4ft', 'ClimbSafe', 'piece', 980000, 1800]],
  paint_accessories: [['Paint Roller 9 inch', 'ColourPro', 'piece', 18000, 1800], ['Masking Tape 24mm', 'ColourPro', 'piece', 6000, 1800]],
  power_tools: [['Hammer Drill 13mm 850W', 'PowerPlus', 'piece', 420000, 1800], ['Angle Grinder 4 inch 900W', 'PowerPlus', 'piece', 310000, 1800]],
  scaffolding_formwork: [['Steel Prop 10ft', 'SiteKing', 'piece', 140000, 1800], ['Scaffolding Frame 5ft', 'SiteKing', 'piece', 380000, 1800]],
  gravel: [['Blue Metal 20mm', 'Local Quarry', 'ton', 110000, 500], ['Blue Metal 40mm', 'Local Quarry', 'ton', 95000, 500]],
  gypsum_pop: [['Gypsum Plaster 25kg', 'WallFine', 'bag', 32000, 1800], ['Plaster of Paris 20kg', 'WallFine', 'bag', 28000, 1800]],
  sand: [['M-Sand Concrete Grade', 'Local Quarry', 'ton', 120000, 500], ['P-Sand Plastering Grade', 'Local Quarry', 'ton', 135000, 500]],
  opc: [['OPC 53 Grade Cement 50kg', 'StrongBuild', 'bag', 36000, 2800], ['OPC 43 Grade Cement 50kg', 'StrongBuild', 'bag', 34000, 2800]],
  ppc: [['PPC Cement 50kg', 'StrongBuild', 'bag', 33000, 2800], ['PPC Water Shield Cement 50kg', 'RockSolid', 'bag', 35000, 2800]],
  white_cement: [['White Cement 5kg', 'BrightWall', 'bag', 32000, 2800], ['White Cement Wall Putty 20kg', 'BrightWall', 'bag', 62000, 1800]],
  concrete_pipes: [['RCC Hume Pipe 300mm NP2', 'PrecastCo', 'piece', 220000, 1800], ['RCC Hume Pipe 600mm NP3', 'PrecastCo', 'piece', 640000, 1800]],
  concrete_walls: [['Precast Compound Wall Panel 6ft', 'PrecastCo', 'piece', 180000, 1800], ['Concrete Compound Wall Post', 'PrecastCo', 'piece', 90000, 1800]],
  precast_concrete: [['Interlocking Paver 60mm', 'PrecastCo', 'sq ft', 4500, 1800], ['Kerb Stone 300mm', 'PrecastCo', 'piece', 18000, 1800]],
  ready_mix_concrete: [['Ready-Mix Concrete M20', 'MixMaster', 'cubic metre', 520000, 1800], ['Ready-Mix Concrete M25', 'MixMaster', 'cubic metre', 560000, 1800]],
  circuit_breakers_dbs: [['MCB 32A Single Pole', 'SafeCircuit', 'piece', 18000, 1800], ['Distribution Board 8 Way', 'SafeCircuit', 'piece', 210000, 1800]],
  led_lights_fixtures: [['LED Bulb 9W', 'BrightLite', 'piece', 9000, 1800], ['LED Panel Light 18W', 'BrightLite', 'piece', 45000, 1800]],
  switches_sockets: [['Modular Switch 6A', 'SwitchCraft', 'piece', 6000, 1800], ['Modular Socket 16A', 'SwitchCraft', 'piece', 14000, 1800]],
  wires_cables: [['FR Wire 1.5 sq mm 90m', 'WireLine', 'coil', 140000, 1800], ['FR Wire 2.5 sq mm 90m', 'WireLine', 'coil', 220000, 1800]],
  chimneys_hobs: [['Kitchen Chimney 60cm', 'CookEase', 'piece', 1450000, 1800], ['Glass Hob 3 Burner', 'CookEase', 'piece', 980000, 1800]],
  kitchen_hardware_fittings: [['Soft Close Hinge', 'FitRight', 'piece', 18000, 1800], ['Telescopic Drawer Channel 18 inch', 'FitRight', 'pair', 42000, 1800]],
  kitchen_cabinets_shutters: [['Kitchen Base Cabinet 600mm', 'KitchenWorks', 'piece', 950000, 1800], ['Acrylic Kitchen Shutter', 'KitchenWorks', 'sq ft', 120000, 1800]],
  kitchen_sinks_taps: [['Steel Kitchen Sink 24x18', 'SinkPro', 'piece', 380000, 1800], ['Kitchen Sink Mixer Tap', 'SinkPro', 'piece', 290000, 1800]],
  wardrobes_accessories: [['Sliding Wardrobe 2 Door', 'KitchenWorks', 'piece', 3200000, 1800], ['Wardrobe Pull-Out Basket', 'FitRight', 'piece', 210000, 1800]],
  decorative_textures: [['Wall Texture Paint 20kg', 'ColourPro', 'bucket', 520000, 1800], ['Metallic Finish 1L', 'ColourPro', 'tin', 110000, 1800]],
  exterior_paints: [['Exterior Emulsion 20L', 'WeatherGuard', 'bucket', 820000, 1800], ['Exterior Emulsion 10L', 'WeatherGuard', 'bucket', 430000, 1800]],
  industrial_coatings: [['Epoxy Floor Coating 4L', 'ShieldCoat', 'tin', 420000, 1800], ['Anti-Corrosive Enamel 4L', 'ShieldCoat', 'tin', 180000, 1800]],
  interior_paints: [['Interior Emulsion 20L', 'ColourPro', 'bucket', 640000, 1800], ['Interior Emulsion 4L', 'ColourPro', 'tin', 140000, 1800]],
  primers_undercoats: [['Wall Primer 20L', 'ColourPro', 'bucket', 380000, 1800], ['Wood Primer 1L', 'ColourPro', 'tin', 32000, 1800]],
  wall_putty: [['Wall Putty 40kg', 'BrightWall', 'bag', 98000, 1800], ['Acrylic Wall Putty 20kg', 'BrightWall', 'bucket', 140000, 1800]],
  wood_coatings_polishes: [['PU Wood Polish 1L', 'WoodShine', 'tin', 68000, 1800], ['Melamine Polish 4L', 'WoodShine', 'tin', 190000, 1800]],
  wall_cladding_panels: [['WPC Wall Cladding Panel 8ft', 'CladPro', 'piece', 210000, 1800], ['ACP Sheet 4mm 8x4', 'CladPro', 'sheet', 360000, 1800]],
  drainage_waste_fittings: [['SWR Pipe 110mm 3m', 'FlowLine', 'piece', 62000, 1800], ['Floor Drain Trap 4 inch', 'FlowLine', 'piece', 18000, 1800]],
  faucets_taps: [['Pillar Cock Chrome', 'AquaTap', 'piece', 85000, 1800], ['Bib Cock Long Body', 'AquaTap', 'piece', 72000, 1800]],
  pipes_fittings: [['CPVC Pipe 1 inch 3m', 'FlowLine', 'piece', 52000, 1800], ['CPVC Elbow 1 inch', 'FlowLine', 'piece', 4500, 1800]],
  sanitary_ware: [['Wall Hung WC', 'CeramiKing', 'piece', 1450000, 1800], ['Wash Basin with Pedestal', 'CeramiKing', 'piece', 520000, 1800]],
  shower_bath_fittings: [['Overhead Shower 8 inch', 'AquaTap', 'piece', 210000, 1800], ['Health Faucet Set', 'AquaTap', 'piece', 68000, 1800]],
  valves_control_fittings: [['Brass Ball Valve 1 inch', 'FlowLine', 'piece', 48000, 1800], ['Float Valve 1/2 inch', 'FlowLine', 'piece', 26000, 1800]],
  adhesives_bonding: [['Synthetic Resin Adhesive 5kg', 'BondFast', 'bucket', 98000, 1800], ['Epoxy Adhesive 1kg', 'BondFast', 'kit', 62000, 1800]],
  construction_chemicals: [['Concrete Admixture 5L', 'ChemBuild', 'can', 72000, 1800], ['Crack Repair Compound 1kg', 'ChemBuild', 'pack', 28000, 1800]],
  sealants: [['Silicone Sealant Clear 280ml', 'SealTight', 'piece', 22000, 1800], ['PU Foam Sealant 500ml', 'SealTight', 'piece', 42000, 1800]],
  tile_adhesives_grouts: [['Tile Adhesive 20kg', 'TileFix', 'bag', 52000, 1800], ['Epoxy Tile Grout 1kg', 'TileFix', 'pack', 68000, 1800]],
  mesh_binding: [['Binding Wire 18 Gauge 25kg', 'SteelMart', 'bundle', 210000, 1800], ['Welded Wire Mesh 6x6', 'SteelMart', 'sheet', 180000, 1800]],
  structural_steel: [['MS Angle 50x50x5mm', 'SteelMart', 'kg', 6800, 1800], ['MS Channel 100x50mm', 'SteelMart', 'kg', 7000, 1800]],
  tmt_bars: [['TMT Bar Fe 550D 12mm', 'SteelMart', 'kg', 6600, 1800], ['TMT Bar Fe 500D 16mm', 'SteelMart', 'kg', 6400, 1800]],
  floor_tiles: [['Vitrified Floor Tile 600x600', 'TileCraft', 'box', 120000, 1800], ['Wooden Finish Floor Tile 200x1200', 'TileCraft', 'box', 180000, 1800]],
  outdoor_parking_tiles: [['Anti-Skid Parking Tile 300x300', 'TileCraft', 'box', 52000, 1800], ['Outdoor Paver Tile 400x400', 'TileCraft', 'box', 68000, 1800]],
  wall_tiles: [['Glossy Wall Tile 300x600', 'TileCraft', 'box', 72000, 1800], ['Kitchen Highlighter Tile 300x450', 'TileCraft', 'box', 64000, 1800]],
  bricks_blocks: [['AAC Block 600x200x150', 'BlockBuild', 'piece', 6500, 1200], ['Red Clay Brick', 'Local Kiln', 'piece', 900, 500]],
  heat_reflective_coatings: [['Heat Reflective Roof Coating 20L', 'CoolRoof', 'bucket', 820000, 1800], ['Solar Reflective White Coat 4L', 'CoolRoof', 'tin', 190000, 1800]],
  liquid_waterproofing: [['Liquid Waterproofing Coat 20kg', 'DryWall', 'bucket', 520000, 1800], ['Cementitious Waterproof Coat 20kg', 'DryWall', 'bag', 280000, 1800]],
  waterproofing_solutions: [['Waterproofing Membrane Roll 10m', 'DryWall', 'roll', 420000, 1800], ['Waterproof Joint Tape 10m', 'DryWall', 'roll', 98000, 1800]],
  doors: [['Flush Door 32mm 7x3ft', 'DoorCraft', 'piece', 420000, 1800], ['WPC Door Frame 7x3ft', 'DoorCraft', 'set', 380000, 1800]],
  door_window_hardware: [['Mortise Door Lock', 'LockSafe', 'piece', 220000, 1800], ['Tower Bolt 6 inch', 'LockSafe', 'piece', 12000, 1800]],
  windows: [['uPVC Sliding Window 4x4ft', 'WinFrame', 'piece', 1450000, 1800], ['Aluminium Window 3x4ft', 'WinFrame', 'piece', 980000, 1800]],
  boards: [['HDHMR Board 18mm 8x4', 'BoardPro', 'sheet', 380000, 1800], ['Plain MDF 12mm 8x4', 'BoardPro', 'sheet', 140000, 1800]],
  laminates: [['Laminate Sheet 1mm 8x4', 'LamiStyle', 'sheet', 120000, 1800], ['Textured Laminate 1mm 8x4', 'LamiStyle', 'sheet', 145000, 1800]],
  plywood_sheets: [['BWP Plywood 18mm 8x4', 'PlyKing', 'sheet', 420000, 1800], ['MR Plywood 12mm 8x4', 'PlyKing', 'sheet', 210000, 1800]],
  timber_hardwood: [['Teak Wood Plank 1 cubic ft', 'TimberYard', 'cubic ft', 420000, 1800], ['Sal Wood Beam 4x3 inch', 'TimberYard', 'cubic ft', 210000, 1800]],
  veneer: [['Teak Veneer Sheet 8x4', 'VeneerArt', 'sheet', 320000, 1800], ['Walnut Veneer Sheet 8x4', 'VeneerArt', 'sheet', 360000, 1800]],
};
/** The categories with no sub-categories (ours beyond GoBuildMart's sixteen), keyed by category. */
export const DEMO_EXTRA_PRODUCTS: Record<string, readonly DemoProduct[]> = {
  kitchen_bath: [['Granite Kitchen Platform Slab', 'StoneCraft', 'sq ft', 18000, 1800], ['Bathroom Mirror Cabinet', 'BathLine', 'piece', 320000, 1800]],
  hardware: [['Stainless Steel Screws Box', 'FixAll', 'box', 22000, 1800], ['Wall Plug Anchors Pack', 'FixAll', 'pack', 9000, 1800]],
  laminates_decor: [['Acrylic Sheet Glossy 8x4', 'LamiStyle', 'sheet', 260000, 1800], ['Decorative Wall Panel 8x4', 'LamiStyle', 'sheet', 180000, 1800]],
  fans_appliances: [['Ceiling Fan 1200mm', 'AirFlow', 'piece', 210000, 1800], ['Exhaust Fan 150mm', 'AirFlow', 'piece', 120000, 1800]],
  cctv_networking: [['CCTV Dome Camera 2MP', 'SecureView', 'piece', 180000, 1800], ['Wi-Fi Router Dual Band', 'SecureView', 'piece', 210000, 1800]],
  safety: [['Safety Helmet', 'SiteSafe', 'piece', 18000, 1800], ['Safety Shoes Steel Toe', 'SiteSafe', 'pair', 120000, 1800]],
};
