/**
 * Which sub-category a product looks like it belongs in, from the words in its
 * name and specification: "Polycab 1.5 sq mm FR Wire" is Wires & Cables.
 *
 * Only a suggestion: the team approves each in the admin, and nothing here
 * changes a product. A product in one of the sixteen categories is matched
 * only against that category's own sub-categories. One in Kitchen & Bath or
 * Hardware & Fittings, which GoBuildMart splits between other categories, may
 * be suggested a move there (a kitchen sink to Modular Kitchen, a door lock to
 * Windows & Doors). Anything no rule matches is left for the team.
 *
 * Each category's rules are tried in order and the first that matches wins,
 * so a narrower one comes before a wider one ("hammer drill" is a power tool
 * before "hammer" makes it a hand tool).
 */
export interface RuleProduct {
  name: string;
  specification: string;
  category: string;
}

export interface SubcategoryMatch {
  category: string;
  subcategory: string;
  /** The words that matched, for the team to see why. */
  matched: string;
}

type Rule = readonly [subcategory: string, pattern: RegExp];

const RULES: Record<string, readonly Rule[]> = {
  // Placement follows GoBuildMart's own shelves, checked against their listing
  // (Dec 2026): where they file a thing somewhere unexpected (enamels under
  // Interior Paints, crack fillers under Sealants), so do we.
  tools: [
    ['concrete_mixers_vibrators', /\b(concrete mixer|mixer machine|vibrator|needle|rebar cutter|bar bender|bender)\b/i],
    ['scaffolding_formwork', /\b(scaffold\w*|formwork|shuttering|steel prop|prop|jack)\b/i],
    ['ladders_work_platforms', /\b(ladder|work platform|step stool)\b/i],
    ['paint_accessories', /\b(roller|paint brush|brush|paint tray|tray|sand ?paper|abrasive|masking|painter'?s? tape|putty knife|putty mixer|scraper|spatula|sander|extension pole|mesh belt|fib(?:re|er) ?glass mesh|insulation tape|wall cleaner|tile cleaner|kleanwall|fungicidal)\b/i],
    ['power_tools', /\b(drill|grinder|cutter|circular saw|jigsaw|saw|blower|heat gun|planer|router|impact driver|rotary hammer|demolition hammer)\b/i],
    ['hand_tools', /\b(hammer|wrench|spanner|screw ?driver|plier|measuring tape|tape measure|spirit level|level|chisel|trowel|hacksaw|tool kit)\b/i],
  ],
  aggregates: [
    ['gypsum_pop', /\b(gypsum|plaster of paris|pop|plaster|dry mix|mortar)\b/i],
    ['sand', /\b(sand|m-sand|p-sand|msand|psand|reti)\b/i],
    ['gravel', /\b(gravel|aggregate|stone|metal|jelly|rodi|grit|wmm|macadam|chips|gsb|sub base|rubble|kapc?hi|kapachi)\b/i],
  ],
  cement: [
    ['white_cement', /\b(white cement|white|putty|crack)\b/i],
    ['ppc', /\b(ppc|pozzolana|composite)\b/i],
    ['opc', /\b(opc|ordinary portland|53 ?grade|43 ?grade)\b/i],
  ],
  concrete: [
    ['ready_mix_concrete', /\b(rmc|ready[- ]?mix|design mix|m ?\d{2}|level(?:l)?ing|screed|underlayment|repair mortar|concrete repair|fast setting)\b/i],
    ['concrete_pipes', /\b(pipe|hume)\b/i],
    ['precast_concrete', /\b(precast|paver|kerb|curb|slab|block|manhole|dhakan|cover|beam)\b/i],
    ['concrete_walls', /\b(wall|compound)\b/i],
  ],
  electrical: [
    ['circuit_breakers_dbs', /\b(contactor|motor starter|starter|auxiliary contact|mccb|rcbo)\b/i],
    // Plugs, bells, cords and fuses sit with the switches there.
    ['switches_sockets', /\b(socket|door ?bell|bell|spike guard|power strip|extension (?:cord|board)|flexi cord|kit ?kat|fuse|overload protector|module|lamp holder|holder|ceiling rose|plug|plug top|adaptor|adapter|junction box|combined unit|night lamp)\b/i],
    ['circuit_breakers_dbs', /\b(mcb|rccb|elcb|isolator|distribution board|db|breaker|changeover)\b/i],
    ['wires_cables', /(\b(wire|cable|flexible|armou?red|core|fr|frls)\b|sq ?\.? ?mm\b)/i],
    ['switches_sockets', /\b(switch|plate|regulator|dimmer|modular)\b/i],
    ['led_lights_fixtures', /\b(led|light|lamp|bulb|batten|downlight|flood ?light|panel|fixture|surface mount)\b/i],
  ],
  modular_kitchen: [
    ['chimneys_hobs', /\b(chimney|hob|cooktop)\b/i],
    ['kitchen_sinks_taps', /\b(sink|tap|faucet|mixer)\b/i],
    // Pull-outs and tandem units are cabinet fittings there, not hardware.
    ['kitchen_cabinets_shutters', /\b(cabinet|shutter|carcass|pull[- ]?out|tandem|corner unit|magic corner)\b/i],
    ['kitchen_hardware_fittings', /\b(shelf support|support|fitting|track|fastener|wheel|sliding)\b/i],
    ['wardrobes_accessories', /\b(wardrobe|almirah|closet|shelf|rack)\b/i],
    ['kitchen_hardware_fittings', /\b(hinge|channel|drawer|basket|handle|runner|lift|soft close|hook|clamp|chain|magnet|bracket|bolt|knob|catch|stopper|screw|clip|socket|hasp|latch|lock|caster|castor|leg)\b/i],
  ],
  paints: [
    ['wall_putty', /\b(putty|knifing paste|crack (?:fill|filler|fix)|gap fix|gap filler|crack paste|plaster coat)\b/i],
    ['decorative_textures', /\b(texture|textured|decorative|stucco|metallic|metalliq|structure paint|sandtex)\b/i],
    ['industrial_coatings', /\b(floor (?:coat|guard|protector|coating)|road marking|rust|anti[- ]?corrosive|epoxy|industrial)\b/i],
    ['wood_coatings_polishes', /\b(thinner|stainer|colou?rant|anti[- ]?termite|sanding sealer|wood primer|wood)\b/i],
    ['primers_undercoats', /\b(primer|undercoat|sealer|damp ?proof|zero damp|salt guard|efflorescence)\b/i],
    ['exterior_paints', /\b(exterior|weather\w*|apex|roof|tile coat|anti[- ]?carbonation|floracem|lime|stone & tile)\b/i],
    // Enamels are on the interior shelf there.
    ['interior_paints', /\b(enamel|interior|emulsion|royale|tractor|distemper|ceiling)\b/i],
    ['wood_coatings_polishes', /\b(melamine|melamyne|pu|polish|varnish|lacquer|stain)\b/i],
    ['industrial_coatings', /\b(protective|metal|aluminium|aluminum)\b/i],
  ],
  // Roofing has one shelf there, so everything in it goes on it.
  roofing: [['wall_cladding_panels', /\b(cladding|panel|acp|wpc|louv(?:er|re)|moulding|molding|beading|sheet|plank|roof\w*|tile)\b/i]],
  plumbing: [
    ['drainage_waste_fittings', /\b(manhole|spreader|grating|floor drain)\b/i],
    ['sanitary_ware', /\b(flush plate|cistern|flushing system|seat cover|seat)\b/i],
    ['pipes_fittings', /\b(hose|nipple|connection pipe|waste pipe|flexible|selfit|tee|coupler|bend|single y|reducer)\b/i],
    // A concealed stop cock is a tap there; a flush cock is a valve.
    ['faucets_taps', /\b(stop ?cock|concealed|angle valve)\b/i],
    ['valves_control_fittings', /\b(valve|ball valve|gate valve|float|flush cock)\b/i],
    ['drainage_waste_fittings', /\b(swr|drain\w*|trap|gully|waste|nahani)\b/i],
    ['shower_bath_fittings', /\b(shower|bath|spout|health faucet|towel)\b/i],
    ['faucets_taps', /\b(tap|faucet|mixer|bib ?cock|pillar cock|angle cock|cock)\b/i],
    ['sanitary_ware', /\b(wc|water closet|closet|basin|urinal|commode|toilet|sink)\b/i],
    ['pipes_fittings', /\b(pipe|cpvc|upvc|pvc|pex\w*|elbow|tee|coupler|reducer|union|bend|fitting|tank|fta|mta)\b/i],
  ],
  adhesives: [
    ['construction_chemicals', /\b(bonding agent|jointing mortar|joint mortar|block fix\w*|bonder|admix|crack key)\b/i],
    // Crack fillers and epoxy packs are on the sealants shelf there.
    ['sealants', /\b(sealant|silicone|caulk|foam|crack (?:fill\w*|seal)|crack filler|araldite)\b/i],
    ['construction_chemicals', /\b(sbr|latex|plaster|integral|admixture|plasticizer|plasticiser|curing|hardener|additive|chemical|hackaid|repair)\b/i],
    ['tile_adhesives_grouts', /\b(grout)\b/i],
    // Tile adhesives are with the other adhesives there.
    ['adhesives_bonding', /\b(tile adhesive|adhesive|fevicol|glue|bond\w*|solvent|solvo\w*|weld-on|mortar)\b/i],
  ],
  steel: [
    ['tmt_bars', /\b(tmt|fe ?-?\d{3}d?|rebar|neosteel)\b/i],
    ['mesh_binding', /\b(mesh|binding|wire)\b/i],
    ['structural_steel', /\b(angle|channel|beam|joist|pipe|sheet|plate|structural|hollow|section|coil|galvalume)\b/i],
    // A bar named only by its diameter ("Panther 12mm"), once nothing above fits.
    ['tmt_bars', /\b(\d{1,2} ?mm)\b/i],
  ],
  tiles: [
    ['outdoor_parking_tiles', /\b(parking|outdoor|paver|anti[- ]?skid|kota)\b/i],
    ['floor_tiles', /\b(step|riser|soluble salt)\b/i],
    ['wall_tiles', /\b(wall)\b/i],
    ['floor_tiles', /(\b(floor|vitrified|porcelain|ceramic|tile|marble|granite|glossy)\b|\d{3,4} ?x ?\d{3,4})/i],
  ],
  walling: [['bricks_blocks', /\b(brick|block|aac|fly ?ash)\b/i]],
  waterproofing: [
    ['liquid_waterproofing', /\b(hydroshield|bitucoat|bitu\w*|dampseal|water repellent|penetrating sealer)\b/i],
    ['heat_reflective_coatings', /\b(heat|reflective|cool roof|chill)\b/i],
    ['waterproofing_solutions', /\b(primer|protect plus|dampstop|superseal|polyrepair)\b/i],
    ['liquid_waterproofing', /\b(liquid|coating|dr\.? ?fixit|sbr|acrylic|polymer|cementitious|elastomeric|brushbond|sealer|emulsion|silicone)\b/i],
    ['waterproofing_solutions', /\b(waterproof\w*|membrane|tape|sheet)\b/i],
  ],
  doors_windows: [
    ['door_window_hardware', /\b(hinge|lock|handle|tower bolt|stopper|closer|knob|latch|silencer|buffer|hasp|chapras?|aldrop|bolt)\b/i],
    ['windows', /\b(window)\b/i],
    ['doors', /\b(door|frame|shutter)\b/i],
  ],
  plywood: [
    // "Veneer Decorative Laminate" is a laminate there.
    ['laminates', /\b(laminate|sunmica|mica)\b/i],
    ['veneer', /\b(veneer)\b/i],
    ['boards', /\b(board|mdf|hdhmr|particle|blockboard|prelam|wpc)\b/i],
    ['timber_hardwood', /\b(timber|teak|hard ?wood|log|sal)\b/i],
    ['plywood_sheets', /\b(ply\w*|bwp|bwr|mr|marine|\d{1,2}(\.\d+)? ?mm)\b/i],
  ],
};

/** Ours GoBuildMart splits: which of their categories each product may move to. */
const MOVES: Record<string, readonly [category: string, subcategory: string, pattern: RegExp][]> = {
  kitchen_bath: [
    ['modular_kitchen', 'chimneys_hobs', /\b(chimney|hob|cooktop)\b/i],
    ['modular_kitchen', 'kitchen_sinks_taps', /\b(kitchen|sink)\b/i],
    ['plumbing', 'shower_bath_fittings', /\b(shower|bath|spout|health faucet|towel)\b/i],
    ['plumbing', 'faucets_taps', /\b(tap|faucet|mixer|cock)\b/i],
    ['plumbing', 'sanitary_ware', /\b(wc|closet|basin|urinal|commode|toilet|cistern)\b/i],
    ['plumbing', 'drainage_waste_fittings', /\b(drain\w*|trap|waste)\b/i],
    // Stone and tiles filed under kitchen & bath by the import.
    ['tiles', 'floor_tiles', /(\b(marble|granite|quartz|tile|stone)\b|\d{3,4} ?x ?\d{3,4})/i],
  ],
  hardware: [
    ['modular_kitchen', 'kitchen_hardware_fittings', /\b(hinge|channel|drawer|basket|runner|soft close|wardrobe|cabinet)\b/i],
    ['doors_windows', 'door_window_hardware', /\b(door|lock|tower bolt|stopper|closer|latch|window|handle|knob)\b/i],
    // Tools filed under hardware by the import.
    ['tools', 'power_tools', /\b(drill|grinder|cutter|saw|blower|heat gun|planer|disc)\b/i],
    ['tools', 'hand_tools', /\b(hammer|wrench|spanner|screw ?driver|plier|measuring tape|spirit level|chisel|trowel)\b/i],
  ],
};

/**
 * A plural is the same thing: "Sheets", "Pipes", "Panels". Every rule's closing
 * word boundary lets an "s" or "es" come before it.
 */
export const plural = (pattern: RegExp) => new RegExp(pattern.source.replace(/\)\\b(\)?)$/, ')(?:e?s)?\\b$1'), pattern.flags);
for (const rules of Object.values(RULES)) {
  (rules as Rule[]).forEach((rule, index) => {
    (rules as Rule[])[index] = [rule[0], plural(rule[1])];
  });
}
for (const moves of Object.values(MOVES)) {
  (moves as [string, string, RegExp][]).forEach((move, index) => {
    (moves as [string, string, RegExp][])[index] = [move[0], move[1], plural(move[2])];
  });
}

export function suggestSubcategory(product: RuleProduct): SubcategoryMatch | null {
  const text = `${product.name} ${product.specification}`;
  for (const [subcategory, pattern] of RULES[product.category] ?? []) {
    const match = pattern.exec(text);
    if (match) return { category: product.category, subcategory, matched: match[0] };
  }
  for (const [category, subcategory, pattern] of MOVES[product.category] ?? []) {
    const match = pattern.exec(text);
    if (match) return { category, subcategory, matched: match[0] };
  }
  return null;
}

/** Every sub-category a rule can suggest, for checking them against the database. */
export function ruleSubcategories(): { category: string; subcategory: string }[] {
  return [
    ...Object.entries(RULES).flatMap(([category, rules]) => rules.map(([subcategory]) => ({ category, subcategory }))),
    ...Object.values(MOVES).flatMap((moves) => moves.map(([category, subcategory]) => ({ category, subcategory }))),
  ];
}
