/**
 * Which type inside its sub-category a product looks like, from its name and
 * specification: "Orbit Armoured Cable" in Wires & Cables is Armored Cables.
 *
 * The types are GoBuildMart's third level, read from their listing in December
 * 2026, and migration 0110 adds exactly these rows. As with sub-categories
 * (subcategory-rules.ts) this only suggests, and the team approves.
 *
 * Within a sub-category the first rule that fits wins, so the narrower comes
 * first. REST takes whatever is left, where GoBuildMart has one shelf for it.
 */
import { plural, type RuleProduct, type SubcategoryMatch } from './subcategory-rules.js';

const REST = 'rest';
type TypeRule = readonly [slug: string, name: string, pattern: RegExp | typeof REST];

export const TYPES: Record<string, readonly TypeRule[]> = {
  concrete_mixers_vibrators: [
    ['rebar_benders_cutters', 'Rebar Benders & Cutters', /\b(rebar|bender|bar cutter)\b/i],
    ['concrete_vibrators', 'Concrete Vibrators (Needle, Poker, External)', /\b(vibrator|needle|poker)\b/i],
    ['diesel_concrete_mixers', 'Diesel-Powered Concrete Mixers', /\b(diesel)\b/i],
    ['portable_concrete_mixers', 'Portable Concrete Mixers', /\b(mixer)\b/i],
  ],
  hand_tools: [
    ['claw_hammers', 'Claw Hammers', /\b(claw)\b/i],
    ['measuring_tapes', 'Measuring Tapes (Standard, Laser)', /\b(tape|laser measure)\b/i],
    ['screwdrivers', 'Screwdrivers (Flathead, Phillips)', /\b(screw ?driver)\b/i],
    ['spanner_sets', 'Spanner Sets', /\b(spanner|wrench)\b/i],
  ],
  ladders_work_platforms: [
    ['extension_ladders', 'Extension Ladders', /\b(extension|telescopic)\b/i],
    ['multi_purpose_ladders', 'Multi-Purpose Ladders', /\b(multi[- ]?purpose|foldable)\b/i],
    ['step_ladders', 'Step Ladders (Aluminium, Fiberglass)', /\b(step)\b/i],
  ],
  paint_accessories: [
    ['painting_tools', 'Painting Tools', /\b(tray|extension pole|masking|scraper|putty knife|putty mixer|sander|sand ?paper|abrasive)\b/i],
    ['paint_brushes', 'Paint Brushes', /\b(brush)\b/i],
    ['paint_rollers', 'Paint Rollers', /\b(roller)\b/i],
  ],
  power_tools: [
    ['angle_grinders', 'Angle Grinders', /\b(grinder)\b/i],
    ['circular_saws', 'Circular Saws', /\b(circular saw)\b/i],
    ['cordless_drills', 'Cordless Drills', /\b(cordless)\b/i],
    ['hammer_drills', 'Hammer Drills', /\b(hammer drill|rotary hammer|impact drill)\b/i],
  ],
  scaffolding_formwork: [
    ['props_adjustable_jacks', 'Props & Adjustable Jacks', /\b(prop|jack)\b/i],
    ['aluminium_scaffolding', 'Aluminium Scaffolding', /\b(alumini?um)\b/i],
  ],
  gravel: [
    ['black_gravel', 'Black Gravel', /\b(black gravel)\b/i],
    ['pea_gravel', 'Pea Gravel', /\b(pea gravel)\b/i],
    ['red_gravel', 'Red Gravel', /\b(red gravel)\b/i],
    ['crushed_stone_aggregates', 'Crushed Stone Aggregates', /\b(metal|aggregate|crushed|macadam|wmm|gsb|grit|rubble|kapc?hi|kapachi|jelly|chips)\b/i],
  ],
  sand: [
    ['p_sand', 'P Sand (Plaster Sand)', /\b(p[-. ]{0,2}sand)\b/i],
    ['river_sand', 'River Sand', /\b(river|reti)\b/i],
    ['coarse_sand', 'Coarse Sand (For Concrete Work)', /\b(coarse|m[- ]?sand|c\. ?sand|robo sand)\b/i],
    ['fine_sand', 'Fine Sand (For Plastering)', /\b(fine|plaster\w*|dust|white sand)\b/i],
  ],
  opc: [
    ['opc_43_grade', 'OPC 43 Grade', /\b(43)\b/i],
    ['opc_53_grade', 'OPC 53 Grade', /\b(53)\b/i],
  ],
  ppc: [['ppc_cement', 'PPC', REST]],
  white_cement: [
    ['white_cement_wall_putty', 'Wall Putty', /\b(putty|crack)\b/i],
    ['white_cement_decorative', 'Decorative Applications', REST],
  ],
  concrete_pipes: [
    ['culvert_pipes', 'Culvert Pipes', /\b(culvert)\b/i],
    ['concrete_drainage_pipes', 'Drainage Pipes', /\b(drainage)\b/i],
    ['rcc_pipes', 'RCC Pipes', /\b(rcc|hume|np ?\d)\b/i],
  ],
  concrete_walls: [
    ['concrete_boundary_wall', 'Concrete Boundary Wall', /\b(boundary|compound)\b/i],
    ['concrete_wall_panels', 'Concrete Wall Panels', /\b(panel)\b/i],
    ['concrete_block_wall', 'Concrete Block Wall', /\b(block)\b/i],
  ],
  precast_concrete: [
    ['precast_drainage_channel', 'Precast Drainage Channel', /\b(drainage|manhole|dhakan|cover)\b/i],
    ['precast_boundary_wall', 'Boundary Wall', /\b(boundary|compound)\b/i],
    ['precast_beams', 'Concrete Beams', /\b(beam)\b/i],
    ['precast_slab', 'Concrete Slab', /\b(slab)\b/i],
    ['precast_panels', 'Concrete Panels', /\b(panel)\b/i],
  ],
  ready_mix_concrete: [
    ['self_compacting_concrete', 'Self-Compacting Concrete', /\b(self[- ]?compacting|scc)\b/i],
    ['standard_mix_concrete', 'Standard Mix Concrete', /\b(rmc|ready[- ]?mix|design mix|m ?[1-3][05])\b/i],
    ['high_strength_concrete', 'High-Strength Concrete', /\b(high[- ]?strength|level(?:l)?ing|heavy[- ]?duty|screed|m ?[4-9][05])\b/i],
  ],
  circuit_breakers_dbs: [
    ['mccbs', 'Molded Case Circuit Breakers (MCCBs)', /\b(mccb|contactor|auxiliary contact|motor starter|mou?lded case)\b/i],
    ['distribution_boards', 'Distribution Boards with Enclosures', /\b(distribution board|db|enclosure)\b/i],
    ['mcbs', 'Miniature Circuit Breakers (MCBs)', /\b(mcb|miniature)\b/i],
  ],
  led_lights_fixtures: [
    ['panel_lights', 'Panel Lights', /\b(panel)\b/i],
    ['flood_lights', 'Flood Lights', /\b(flood ?light|street ?light|high ?bay)\b/i],
    ['led_tube_lights', 'LED Tube Lights', /\b(tube ?light|tube|batten)\b/i],
    ['led_bulbs', 'LED Bulbs', /\b(bulb|lamp|cob)\b/i],
    ['decorative_led_fixtures', 'Decorative LED Fixtures', /\b(down ?light|decorative|bollard|spot ?light|strip|recessed|retail|track|wall light|foot ?light|profile light|bulkhead)\b/i],
  ],
  switches_sockets: [
    ['usb_charging_sockets', 'USB Charging Sockets', /\b(usb\w*)\b/i],
    ['weatherproof_switches_sockets', 'Weatherproof Switches & Sockets', /\b(weather ?proof|ip ?55|ip ?65)\b/i],
    ['smart_switches', 'Smart Switches', /\b(smart|touch|wi-?fi|door ?bell|wireless)\b/i],
    ['standard_sockets', 'Standard Sockets', /\b(socket|lamp holder|holder|ceiling rose|plug|adaptor|adapter|extension|spike guard)\b/i],
    ['modular_switches', 'Modular Switches', /\b(switch|modular|plate|regulator|fan reg|dimmer|module|[12][- ]?way)\b/i],
  ],
  wires_cables: [
    ['aluminum_wires', 'Aluminum Wires', /\b(alumini?um)\b/i],
    ['armored_cables', 'Armored Cables', /\b(armou?red)\b/i],
    ['fire_resistant_cables', 'Fire-Resistant Cables', /\b(zhfr|hffr|fire[- ]?(?:resistant|survival))\b/i],
    ['flexible_cables', 'Flexible Cables', /\b(flex\w*|multi ?core|round cable)\b/i],
    ['copper_wires', 'Copper Wires', /(\b(copper|wire|fr|frls|hrfr|single ?core)\b|sq ?\.? ?mm\b)/i],
  ],
  chimneys_hobs: [
    ['induction_hobs', 'Induction Hobs', /\b(induction)\b/i],
    ['gas_hobs', 'Gas Hobs', /\b(hob|cooktop|burner)\b/i],
    ['island_chimneys', 'Island Chimneys', /\b(island)\b/i],
    ['wall_mounted_chimneys', 'Wall Mounted Chimneys', /\b(chimney)\b/i],
  ],
  kitchen_hardware_fittings: [
    ['cabinet_handles_knobs', 'Cabinet Handles & Knobs', /\b(handle(?! pin)|knob)\b/i],
    ['cabinet_hinges', 'Cabinet Hinges', /\b(hinge|sensys)\b/i],
    ['drawer_slides_rails', 'Drawer Slides & Rails', /\b(drawer|channel|telescopic|undermount|quadro|runner|tandem ?box|slide)\b/i],
    ['shelf_brackets', 'Shelf Brackets', /\b(shelf support|bracket)\b/i],
    ['wardrobe_rails_hooks', 'Wardrobe Rails & Hooks', /\b(hook|sliding|track|rail|wardrobe)\b/i],
    ['modular_kitchen_fittings', 'Modular Kitchen Fittings', REST],
  ],
  kitchen_cabinets_shutters: [
    ['base_cabinets', 'Base Cabinets', /\b(base)\b/i],
    ['wall_cabinets', 'Wall Cabinets', /\b(wall cabinet)\b/i],
    ['tall_cabinets', 'Tall Cabinets', /\b(tall|pantry)\b/i],
    ['pull_out_drawers', 'Pull-Out Drawers', /\b(pull[- ]?out|drawer|tandem ?box|slim box|matrix box|innotech|cargo|larder)\b/i],
  ],
  kitchen_sinks_taps: [
    ['granite_composite_sinks', 'Granite Composite Sinks', /\b(quartz|granite|composite)\b/i],
    ['double_bowl_sinks', 'Double Bowl Sinks', /\b(double bowl)\b/i],
    ['single_bowl_sinks', 'Single Bowl Sinks', /\b(single bowl)\b/i],
    ['stainless_steel_sinks', 'Stainless Steel Sinks', /\b(steel|ss|handmade|deep drawn|kitchen sink)\b/i],
  ],
  wardrobes_accessories: [
    ['sliding_door_wardrobes', 'Sliding Door Wardrobes', /\b(sliding|topline)\b/i],
    ['hinged_door_wardrobes', 'Hinged Door Wardrobes', /\b(hinged)\b/i],
    ['pull_out_shelves_hooks', 'Pull-Out Shelves & Hooks', /\b(pull[- ]?out|shelf|basket|hook)\b/i],
  ],
  decorative_textures: [
    ['marble_texture_paint', 'Marble Texture Paint', /\b(marble)\b/i],
    ['metal_paint', 'Metal Paint', /\b(metal\w*|glitter|alumini?um)\b/i],
    ['exterior_texture_paint', 'Exterior Texture Paint', /\b(exterior|rustic)\b/i],
    ['wall_texture_paint', 'Wall Texture Paint', REST],
  ],
  exterior_paints: [
    ['roof_paint', 'Roof Paint', /\b(roof|tile coat)\b/i],
    ['weatherproof_exterior_paints', 'Weatherproof Exterior Paints', /\b(weather\w*|waterproof|rain ?coat)\b/i],
    ['cement_paint', 'Cement Paint', REST],
  ],
  industrial_coatings: [
    ['industrial_thinner', 'Industrial Thinner', /\b(thinner)\b/i],
    ['floor_coatings', 'Floor Coatings', /\b(floor|road marking)\b/i],
    ['epoxy_coatings', 'Epoxy Coatings', /\b(epoxy)\b/i],
    ['anti_rust_coating', 'Anti Rust Coating', /\b(rust|zinc|red oxide|alumini?um|tmt)\b/i],
    ['anti_corrosion_coatings', 'Anti-Corrosion Coatings', /\b(corros\w*)\b/i],
  ],
  interior_paints: [
    ['distemper_paints', 'Distemper Paints', /\b(distemper)\b/i],
    ['enamel_paints', 'Enamel Paints', /\b(enamel|synthetic|luxol|hi(?:gh)?[- ]?gloss)\b/i],
    ['emulsion_paints', 'Emulsion Paints', REST],
  ],
  primers_undercoats: [
    ['damp_proof_paint', 'Damp Proof Paint', /\b(damp\w*|waterproof\w*)\b/i],
    ['metal_primers', 'Metal Primers', /\b(metal|oxide|zinc|steel)\b/i],
    ['wood_primers', 'Wood Primers', /\b(wood)\b/i],
    ['wall_primers', 'Wall Primers', REST],
  ],
  wall_putty: [['wall_putty_putty', 'Putty', REST]],
  wood_coatings_polishes: [
    ['pu_thinner', 'PU Thinner', /\b(thinner pu|pu thinner)\b/i],
    ['wood_coating_thinner', 'Wood Coating Thinner', /\b(thinner)\b/i],
    ['melamine_polish', 'Melamine Polish', /\b(melamine|melamyne)\b/i],
    ['pu_coatings', 'PU Coatings (Polyurethane)', /\b(pu coating|sealer|exterior pu)\b/i],
    ['varnish_paint', 'Varnish Paint', /\b(varnish)\b/i],
    ['stains_varnishes', 'Stains & Varnishes', /\b(stain|stainer|colou?rant)\b/i],
    ['pu_wood_finishes', 'PU Wood Finishes', /\b(pu|polyurethane|1k|2k|wood finish)\b/i],
  ],
  wall_cladding_panels: [
    ['metal_wall_cladding', 'Metal Wall Cladding', /\b(metal\w*|acp|alumini?um|steel)\b/i],
    ['pvc_wall_cladding', 'PVC Wall Cladding', /\b(pvc|wpc|louv(?:er|re)|fluted|moulding|charcoal)\b/i],
  ],
  drainage_waste_fittings: [
    ['bottle_traps', 'Bottle Traps', /\b(bottle trap)\b/i],
    ['waste_coupling_sets', 'Waste Coupling Sets', /\b(coupling)\b/i],
    ['drain_covers_gratings', 'Drain Covers / Gratings', /\b(cover|grating|jali)\b/i],
    ['p_traps_s_traps', 'P-Traps / S-Traps', /\b([psq][- ]?trap)\b/i],
    ['floor_drains', 'Floor Drains', /\b(floor drain|floor trap|nahani|drain trap|drain)\b/i],
  ],
  // The first two are on Sanitary Ware's menu there, but with no product in
  // it; their angle valves are with the taps, so the shelf is here.
  faucets_taps: [
    ['angle_valves_stop_cocks', 'Angle Valves & Stop Cocks', /\b(angle valve|angle cock|angular|stop ?cock)\b/i],
    ['sensor_automatic_faucets', 'Sensor / Automatic Faucets', /\b(sensor|automatic)\b/i],
    ['bib_taps', 'Bib Taps', /\b(bib\w*|pillar|long body|long nose)\b/i],
    ['wall_mounted_faucets', 'Wall-Mounted Faucets', /\b(wall|sink|mixer)\b/i],
  ],
  pipes_fittings: [
    ['plugs_caps', 'Plugs & Caps', /\b(cap|plug)\b/i],
    ['elbows', 'Elbows (90°, 45°)', /\b(elbow|degree bend|bend (?:45|87|90)\S*)\b/i],
    ['tees', 'Tees', /\b(tee|single y|double y)\b/i],
    ['unions_adapters', 'Unions & Adapters', /\b(union|adaptor|adapter|mta|fta|nipple)\b/i],
    ['couplers', 'Couplers', /\b(coupler)\b/i],
    ['pipe_fittings_other', 'Fittings', /\b(fitting|bend|reducer|hose|bush|cross|clamp)\b/i],
    ['cpvc_pipes', 'CPVC Pipes', /\b(cpvc|flowguard)\b/i],
    ['upvc_pipes', 'UPVC Pipes', /\b(upvc)\b/i],
    ['pipes', 'Pipes', /\b(pipe|pvc|swr|pex\w*)\b/i],
  ],
  sanitary_ware: [
    ['closet_seats_covers', 'Closet Seats & Covers', /\b(seat)\b/i],
    ['indian_closet', 'Indian Closet / Squatting Pan', /\b(squatting|orissa|indian)\b/i],
    ['urinals', 'Urinals', /\b(urinal)\b/i],
    ['countertop_basins', 'Countertop Basins', /\b(counter ?top|table ?top)\b/i],
    ['pedestal_basins', 'Pedestal Basins', /\b(pedestal)\b/i],
    ['wall_mounted_basins', 'Wall-Mounted Basins', /\b(wall[- ]?(?:mounted|hung) (?:wash )?basin|integrated)\b/i],
    ['wash_basins', 'Wash Basins', /\b(basin)\b/i],
    ['sanitary_fittings_sets', 'Sanitary Fittings Sets', /\b(flush plate|flush tank|cistern|robe hook|towel|soap|tumbler|flushing system|paper holder)\b/i],
    ['water_closets', 'Water Closets (WC) / Western Commode', /\b(wc|closet|commode|toilet|one piece|ewc)\b/i],
  ],
  shower_bath_fittings: [
    ['shower_arms_rails', 'Shower Arms & Rails', /\b(arm|rail|towel)\b/i],
    ['hand_shower', 'Hand Shower', /\b(hand shower|telephone shower|health faucet)\b/i],
    ['shower_systems', 'Shower Systems', /\b(shower panel|shower system|body jet)\b/i],
    ['mixers_diverters', 'Mixers (Wall / Concealed / Diverter)', /\b(mixer|diverter)\b/i],
    ['bath_faucets', 'Bath Faucets', /\b(spout|bath ?tub|bath filler)\b/i],
    ['overhead_shower', 'Overhead Shower', /\b(shower)\b/i],
  ],
  valves_control_fittings: [
    ['check_valves', 'Check Valves', /\b(check|non[- ]?return|nrv)\b/i],
    ['pressure_reducing_valves', 'Pressure Reducing Valves', /\b(pressure reducing|prv)\b/i],
    ['ball_valves', 'Ball Valves', /\b(ball)\b/i],
    ['stop_valves', 'Stop Valves', /\b(stop|flush|gate valve|cock)\b/i],
  ],
  adhesives_bonding: [
    ['tile_grouts', 'Tile Grouts', /\b(grout)\b/i],
    ['tile_adhesive', 'Tile Adhesive', /\b(tile|c[12]t\w*|roff|non skid)\b/i],
    ['wood_adhesive', 'Wood Adhesive', /\b(wood\w*|fevicol|edge banding)\b/i],
    ['industrial_adhesive', 'Industrial Adhesive', /\b(solvent|solvo\w*|weld-on|bond-tite)\b/i],
    ['polymer_adhesive', 'Polymer Adhesive', /\b(polymer|block|pu|latex)\b/i],
    ['epoxy_adhesives', 'Epoxy Adhesives', /\b(epoxy|araldite)\b/i],
  ],
  construction_chemicals: [
    ['corrosion_inhibitors', 'Corrosion Inhibitors', /\b(rust\w*|corros\w*)\b/i],
    ['curing_compounds', 'Curing Compounds', /\b(curing|hardener|sealer)\b/i],
    ['crack_repair_materials', 'Crack Repair Materials', /\b(crack)\b/i],
    ['superplasticizers', 'Superplasticizers', /\b((?:super ?)?plastici[sz]er)\b/i],
    ['concrete_admixtures', 'Concrete Admixtures', /\b(admix\w*|integral|plaster)\b/i],
    ['bonding_agents', 'Bonding Agents', /\b(bond\w*|sbr|latex|repair)\b/i],
  ],
  sealants: [
    ['dispensing_guns', 'Dispensing Guns', /\b(gun(?! grade))\b/i],
    ['acrylic_sealants', 'Acrylic Sealants', /\b(acrylic|crack fill)\b/i],
    ['pu_sealant', 'PU Sealant', /\b(pu|polyurethane|foam)\b/i],
    ['joint_sealant', 'Joint Sealant', /\b(joint|polysulphide|crack seal)\b/i],
    ['silicone_sealants', 'Silicone Sealants', /\b(silicone?)\b/i],
  ],
  tile_adhesives_grouts: [
    ['epoxy_tile_grout', 'Epoxy Tile Grout', /\b(epoxy)\b/i],
    ['tile_gap_filler', 'Tile Gap Filler', /\b(spacer|wedge|gap|crack)\b/i],
    ['tile_grout', 'Tile Grout', /\b(grout)\b/i],
    ['tile_adhesives', 'Tile Adhesives', /\b(adhesive)\b/i],
  ],
  mesh_binding: [['hb_wire', 'HB Wire', /\b(hb wire|hard bright)\b/i]],
  structural_steel: [['c_channels', 'C-Channels', /\b(channel|ismc)\b/i]],
  tmt_bars: [
    ['fe_500_grade', 'Fe-500 Grade', /\b(fe ?-?500\w?|500d)\b/i],
    ['fe_550_grade', 'Fe-550 Grade', /\b(fe ?-?550\w?|550d)\b/i],
  ],
  floor_tiles: [
    ['stair_tiles', 'Stair Tiles', /\b(step|stair|riser)\b/i],
    ['granite_tiles', 'Granite Tiles', /\b(granite|black galaxy)\b/i],
    ['vitrified_tiles', 'Vitrified Tiles', /\b(vitrified|stonegres|gvt|pgvt|double charge|glossy|soluble salt|floor tile)\b/i],
  ],
  outdoor_parking_tiles: [
    ['parking_tiles', 'Parking Tiles', /\b(parking)\b/i],
    ['terracotta_tiles', 'Terracotta Tiles', /\b(terracotta|kota)\b/i],
  ],
  wall_tiles: [['kitchen_wall_tiles', 'Kitchen Wall Tiles', /\b(kitchen)\b/i]],
  bricks_blocks: [
    ['concrete_cover_block', 'Concrete Cover Block', /\b(cover block)\b/i],
    ['aac_blocks', 'Autoclaved Aerated Concrete (AAC)', /\b(aac|aerated|aerocon)\b/i],
  ],
  heat_reflective_coatings: [
    ['solar_reflective_coatings', 'Solar Reflective Coatings', /\b(solar)\b/i],
    ['cool_roof_coatings', 'Cool Roof Coatings', REST],
  ],
  liquid_waterproofing: [
    ['polyurea_waterproofing', 'Polyurea Waterproofing Solutions', /\b(polyurea)\b/i],
    ['bituminous_waterproofing', 'Bituminous Liquid Waterproofing', /\b(bitu\w*|asphalt|tar)\b/i],
    ['cementitious_coatings', 'Cementitious Waterproof Coatings', /\b(cementitious|2k|3k)\b/i],
    ['concrete_surface_sealers', 'Concrete Surface Sealers', /\b(sealer|repellent)\b/i],
    ['elastomeric_coatings', 'Elastomeric Coatings', /\b(elastomeric)\b/i],
    ['liquid_applied_membranes', 'Liquid Applied Membranes (Polyurethane, Acrylic)', /\b(membrane|pu|polyurethane|integral)\b/i],
    ['waterproofing_paints_coatings', 'Waterproofing Paints & Coatings', REST],
  ],
  waterproofing_solutions: [
    ['waterproofing_crack_fillers', 'Crack Fillers', /\b(crack)\b/i],
    ['waterproofing_liquids_coatings', 'Waterproofing Liquids & Coatings', /\b(coating|liquid)\b/i],
  ],
  doors: [
    ['flush_doors', 'Flush Doors', /\b(flush)\b/i],
    ['wpc_doors', 'WPC Doors', /\b(wpc)\b/i],
    ['pvc_doors', 'PVC Doors', /\b(pvc)\b/i],
    ['laminated_doors', 'Laminated Doors', /\b(laminated?)\b/i],
    ['metal_doors', 'Metal Doors', /\b(steel|metal)\b/i],
    ['solid_wood_doors', 'Solid Wood Doors', /\b(teak|solid wood)\b/i],
  ],
  door_window_hardware: [
    ['door_closers', 'Door Closers', /\b(closer)\b/i],
    ['thresholds', 'Thresholds', /\b(threshold)\b/i],
    ['door_stoppers', 'Stoppers', /\b(stopper|silencer|buffer)\b/i],
    ['door_hinges', 'Hinges', /\b(hinge)\b/i],
    ['door_handles', 'Handles', /\b(handle|knob)\b/i],
    ['door_locks', 'Locks', /\b(lock|padlock|nav-?tal|tribolt|tower bolt|aldrop|latch|hasp|mortise)\b/i],
  ],
  windows: [
    ['upvc_windows', 'uPVC Windows', /\b(upvc)\b/i],
    ['sliding_windows', 'Sliding Windows', /\b(3 track)\b/i],
    ['aluminium_windows', 'Aluminium Windows', /\b(alumini?um)\b/i],
    ['steel_windows', 'Steel Windows', /\b(steel|ms)\b/i],
    ['wooden_windows', 'Wooden Windows', /\b(wood\w*|teak)\b/i],
  ],
  boards: [
    ['hdmr_board', 'HDMR Board', /\b(hdmr|hdhmr)\b/i],
    ['mdf_board', 'MDF Board', /\b(mdf)\b/i],
    ['plywood_board', 'Plywood Board', /\b(block ?board)\b/i],
  ],
  laminates: [
    ['fluted_laminates', 'Fluted Laminates', /\b(flut\w*|flt)\b/i],
    ['acrylic_laminates', 'Acrylic Laminates', /\b(acrylic)\b/i],
    ['pvc_laminates', 'PVC Laminates', /\b(pvc)\b/i],
    ['laminate_sheets', 'Laminate Sheets', REST],
  ],
  plywood_sheets: [
    ['laminate_flooring', 'Laminate Flooring', /\b(flooring)\b/i],
    ['fire_retardant_plywood', 'Fire-Retardant Plywood', /\b(fire|fr)\b/i],
    ['flexible_plywood', 'Flexible Plywood', /\b(flexi\w*)\b/i],
    ['marine_plywood', 'Marine Plywood', /\b(marine)\b/i],
    ['calibrated_plywood', 'Calibrated Plywood', /\b(calibrated)\b/i],
    ['waterproof_plywood', 'Waterproof Plywood (BWP/BWR)', /\b(bwp|bwr|waterproof|710|structural)\b/i],
    ['mr_grade_plywood', 'MR Grade Plywood', /\b(mr)\b/i],
    ['commercial_plywood', 'Commercial Plywood', /\b(commercial|303)\b/i],
  ],
  timber_hardwood: [
    ['teakwood', 'Teakwood', /\b(teak\w*)\b/i],
    ['oakwood', 'Oakwood', /\b(oak\w*)\b/i],
    ['salwood', 'Salwood', /\b(sal|salwood)\b/i],
  ],
  veneer: [
    ['teak_veneer', 'Teak Veneer', /\b(teak)\b/i],
    ['walnut_veneer', 'Walnut Veneer', /\b(walnut)\b/i],
    ['oak_veneer', 'Oak Veneer', /\b(oak)\b/i],
    ['veneer_sheets', 'Veneer Sheets', /\b(ash)\b/i],
    ['wood_veneer', 'Wood Veneer', REST],
  ],
};

const RULES = new Map(
  Object.entries(TYPES).map(([subcategory, types]) => [
    subcategory,
    types.map(([slug, , pattern]) => ({ slug, pattern: pattern === REST ? null : plural(pattern) })),
  ]),
);

/** The type in `subcategory` a product's words point to, as a suggestion for that shelf. */
export function suggestType(product: RuleProduct, subcategory: string): SubcategoryMatch | null {
  const text = `${product.name} ${product.specification}`;
  for (const { slug, pattern } of RULES.get(subcategory) ?? []) {
    if (pattern === null) return { category: product.category, subcategory: slug, matched: 'no other type here' };
    const match = pattern.exec(text);
    if (match) return { category: product.category, subcategory: slug, matched: match[0] };
  }
  return null;
}
