import { type SQL, type SQLWrapper, sql } from 'drizzle-orm';

/**
 * City names people use, against the districts India Post files them under.
 *
 * A place is stored as a district: a flat in Whitefield is in "Bengaluru
 * Urban" and one in Hubballi is in "Dharwad". People search for "Bengaluru",
 * "Bangalore" or "Hubballi". Every place search goes through this one list, so
 * the location picker, the listings and the directories agree.
 *
 * District spellings and pincodes are the India Post dataset's own
 * ("Ahmadabad", "Visakhapatanam", "S.a.s Nagar"), not corrections to make.
 */
interface City {
  /** The name to show first, then other names and old spellings. */
  names: string[];
  /** What else the location picker offers it for, without it being that place. */
  offeredFor?: string[];
  /** The city's main pincode. A region such as Delhi NCR has none and is not offered as a place. */
  pincode?: string;
  /** Districts by state: Aurangabad, for one, is a district in two of them. */
  districts: Record<string, string[]>;
  /** Those of its districts that carry its name from end to end: "Bengaluru Urban", or an old spelling. */
  whole?: string[];
  /** How the city's own pincodes start, where its suburbs are filed under districts that reach far outside it. */
  pincodesFrom?: string;
}

const DELHI_DISTRICTS = [
  'New Delhi',
  'Central',
  'East',
  'North',
  'North East',
  'North West',
  'Shahdara',
  'South',
  'South East',
  'South West',
  'West',
];

/** Whole names that are places in other states as well: Aurangabad in Bihar, "East" and "North" anywhere. */
const WHOLE_BUT_SHARED = new Set(['Aurangabad', ...DELHI_DISTRICTS]);

const CITIES: City[] = [
  {
    names: ['Delhi NCR', 'NCR'],
    districts: {
      Delhi: DELHI_DISTRICTS,
      Haryana: ['Gurugram', 'Faridabad'],
      'Uttar Pradesh': ['Gautam Buddha Nagar', 'Ghaziabad'],
    },
  },
  {
    names: ['New Delhi', 'Delhi'],
    offeredFor: ['Delhi NCR', 'NCR'],
    pincode: '110001',
    districts: { Delhi: DELHI_DISTRICTS },
    whole: DELHI_DISTRICTS,
  },
  { names: ['Gurugram', 'Gurgaon'], pincode: '122001', districts: { Haryana: ['Gurugram'] } },
  { names: ['Noida'], pincode: '201301', districts: { 'Uttar Pradesh': ['Gautam Buddha Nagar'] } },
  { names: ['Greater Noida'], pincode: '201310', districts: { 'Uttar Pradesh': ['Gautam Buddha Nagar'] } },
  { names: ['Kanpur'], pincode: '208001', districts: { 'Uttar Pradesh': ['Kanpur Nagar'] } },
  { names: ['Prayagraj', 'Allahabad'], pincode: '211001', districts: { 'Uttar Pradesh': ['Prayagraj'] } },
  { names: ['Varanasi', 'Banaras', 'Benares'], pincode: '221001', districts: { 'Uttar Pradesh': ['Varanasi'] } },
  { names: ['Mohali'], pincode: '160062', districts: { Punjab: ['S.a.s Nagar'] } },

  {
    names: ['Bengaluru', 'Bangalore'],
    pincode: '560001',
    districts: { Karnataka: ['Bengaluru Urban', 'Bengaluru Rural'] },
    whole: ['Bengaluru Urban'],
  },
  { names: ['Hubballi', 'Hubli', 'Huballi', 'Hubballi-Dharwad', 'Hubli-Dharwad'], pincode: '580020', districts: { Karnataka: ['Dharwad'] } },
  { names: ['Mysuru', 'Mysore'], pincode: '570001', districts: { Karnataka: ['Mysuru'] } },
  { names: ['Belagavi', 'Belgaum'], pincode: '590001', districts: { Karnataka: ['Belagavi'] } },
  { names: ['Mangaluru', 'Mangalore'], pincode: '575001', districts: { Karnataka: ['Dakshina Kannada'] } },
  { names: ['Kalaburagi', 'Gulbarga'], pincode: '585101', districts: { Karnataka: ['Kalaburagi'] } },
  { names: ['Shivamogga', 'Shimoga'], pincode: '577201', districts: { Karnataka: ['Shivamogga'] } },
  { names: ['Ballari', 'Bellary'], pincode: '583101', districts: { Karnataka: ['Ballari'] } },
  // Bijapur is also a district of Chhattisgarh today, so searching for it means that one.
  { names: ['Vijayapura'], offeredFor: ['Bijapur'], pincode: '586101', districts: { Karnataka: ['Vijayapura'] } },
  { names: ['Tumakuru', 'Tumkur'], pincode: '572101', districts: { Karnataka: ['Tumakuru'] } },
  { names: ['Davangere', 'Davanagere'], pincode: '577001', districts: { Karnataka: ['Davangere'] } },

  {
    names: ['Mumbai', 'Bombay'],
    pincode: '400001',
    districts: { Maharashtra: ['Mumbai', 'Mumbai Suburban'] },
    whole: ['Mumbai', 'Mumbai Suburban'],
  },
  { names: ['Navi Mumbai'], pincode: '400703', districts: { Maharashtra: ['Thane'] } },
  { names: ['Pune', 'Poona'], pincode: '411001', districts: { Maharashtra: ['Pune'] } },
  { names: ['Nashik', 'Nasik'], pincode: '422001', districts: { Maharashtra: ['Nashik'] } },
  {
    names: ['Chhatrapati Sambhajinagar', 'Sambhajinagar'],
    pincode: '431001',
    districts: { Maharashtra: ['Aurangabad'] },
    whole: ['Aurangabad'],
  },
  { names: ['Ahilyanagar'], pincode: '414001', districts: { Maharashtra: ['Ahmednagar'] }, whole: ['Ahmednagar'] },
  { names: ['Panaji', 'Panjim'], pincode: '403001', districts: { Goa: ['North Goa'] } },
  { names: ['Ahmedabad'], pincode: '380001', districts: { Gujarat: ['Ahmadabad'] }, whole: ['Ahmadabad'] },
  { names: ['Vadodara', 'Baroda'], pincode: '390001', districts: { Gujarat: ['Vadodara'] } },

  // Kukatpally and Miyapur are in Medchal Malkajgiri, L B Nagar in Ranga Reddy.
  {
    names: ['Hyderabad'],
    pincode: '500001',
    districts: { Telangana: ['Hyderabad', 'Medchal Malkajgiri', 'Ranga Reddy'] },
    pincodesFrom: '500',
  },
  { names: ['Secunderabad'], pincode: '500003', districts: { Telangana: ['Hyderabad'] } },
  { names: ['Warangal'], pincode: '506002', districts: { Telangana: ['Warangal', 'Hanumakonda'] } },
  { names: ['Visakhapatnam', 'Vizag'], pincode: '530001', districts: { 'Andhra Pradesh': ['Visakhapatanam'] }, whole: ['Visakhapatanam'] },
  { names: ['Vijayawada'], pincode: '520001', districts: { 'Andhra Pradesh': ['Ntr'] } },
  { names: ['Tirupati'], pincode: '517501', districts: { 'Andhra Pradesh': ['Tirupati', 'Chittoor'] } },
  { names: ['Rajahmundry', 'Rajamahendravaram'], pincode: '533101', districts: { 'Andhra Pradesh': ['East Godavari'] } },
  { names: ['Nellore'], pincode: '524001', districts: { 'Andhra Pradesh': ['Spsr Nellore'] }, whole: ['Spsr Nellore'] },
  { names: ['Chennai', 'Madras'], pincode: '600001', districts: { 'Tamil Nadu': ['Chennai'] } },
  { names: ['Tiruchirappalli', 'Trichy'], pincode: '620001', districts: { 'Tamil Nadu': ['Tiruchirappalli'] } },
  { names: ['Puducherry', 'Pondicherry'], pincode: '605001', districts: { Puducherry: ['Pondicherry'] }, whole: ['Pondicherry'] },
  { names: ['Kochi', 'Cochin', 'Ernakulam'], pincode: '682001', districts: { Kerala: ['Ernakulam'] } },
  { names: ['Kozhikode', 'Calicut'], pincode: '673001', districts: { Kerala: ['Kozhikode'] } },
  { names: ['Thiruvananthapuram', 'Trivandrum'], pincode: '695001', districts: { Kerala: ['Thiruvananthapuram'] } },
  { names: ['Thrissur', 'Trichur'], pincode: '680001', districts: { Kerala: ['Thrissur'] } },

  { names: ['Kolkata', 'Calcutta'], pincode: '700001', districts: { 'West Bengal': ['Kolkata'] } },
  { names: ['Bhubaneswar'], pincode: '751001', districts: { Odisha: ['Khordha'] } },
  { names: ['Rourkela'], pincode: '769001', districts: { Odisha: ['Sundargarh'] } },
  { names: ['Jamshedpur'], pincode: '831001', districts: { Jharkhand: ['East Singhbum'] } },
  { names: ['Guwahati', 'Gauhati'], pincode: '781001', districts: { Assam: ['Kamrup Metro'] } },
];

/** A % or _ somebody typed is a character, not a wildcard. */
export function escapeLike(typed: string): string {
  return typed.replace(/[\\%_]/g, '\\$&');
}

function escapeRegex(name: string): string {
  return name.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');
}

/** Cities with a name starting with what was typed: "Bang" and "bengal" both find Bengaluru. */
export function citiesStartingWith(typed: string): Array<{ name: string; pincode: string }> {
  const prefix = typed.trim().toLowerCase();
  return CITIES.flatMap(({ names, offeredFor = [], pincode }) =>
    pincode && [...names, ...offeredFor].some((name) => name.toLowerCase().startsWith(prefix))
      ? [{ name: names[0]!, pincode }]
      : [],
  );
}

/** Every name a city goes by inside its own state, where none of them can mean another place. */
function namesInState({ names, offeredFor = [], whole = [] }: City): string[] {
  return [...names, ...offeredFor, ...whole];
}

/** The names that mean this city even when no state is given. */
function namesAnywhere({ names, whole = [] }: City): string[] {
  return [...names, ...whole.filter((name) => !WHOLE_BUT_SHARED.has(name))];
}

const isSame = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Every way one city is written on a listing, in lower case: "bengaluru", "bangalore", "bengaluru urban". */
export function citySpellings(city: string, state: string): string[] {
  const shared = CITIES.find(
    (candidate) =>
      candidate.pincode &&
      Object.keys(candidate.districts).some((name) => isSame(name, state)) &&
      namesInState(candidate).some((name) => isSame(name, city)),
  );
  return [city, ...(shared ? namesInState(shared) : [])].map((name) => name.trim().toLowerCase());
}

/**
 * What something aimed at a town may be aimed at, in lower case: any of its
 * names, or a district it is in. Hubballi: "hubballi", "hubli", "dharwad".
 */
export function namesCovering(city: string): string[] {
  const shared = CITIES.filter(
    (candidate) => candidate.pincode && namesAnywhere(candidate).some((name) => isSame(name, city)),
  );
  const names = shared.flatMap((town) => [...town.names, ...Object.values(town.districts).flat()]);
  return [...new Set([city, ...names].map((name) => name.trim().toLowerCase()))];
}

/** The towns these areas name: "Sec 16 Noida" is in Noida, but "Hubli Road" may lead there from anywhere. */
function townsNamedIn(localities: string[], cities: City[], district: string): Set<string> {
  // The district's own town is one of them: "Dharwad City" is in Dharwad, not Hubballi.
  const spellings: Array<[name: string, town: string]> = cities.flatMap((city) =>
    namesInState(city).map((name): [string, string] => [name, city.names[0]!]),
  );
  if (!spellings.some(([name]) => isSame(name, district))) spellings.push([district, district]);
  // Longest first, and each match taken out, so "Greater Noida" is not also Noida.
  spellings.sort(([a], [b]) => b.length - a.length);

  const towns = new Set<string>();
  for (const locality of localities) {
    // "Kothamangalam SO Ernakulam" is a post office in Kothamangalam: what follows is its district, not its town.
    let rest = locality.replace(/\s[SHB]O\s.*$/, '');
    for (const [name, town] of spellings) {
      const word = new RegExp(`(?<!\\p{L})${escapeRegex(name)}(?!\\p{L}|[\\s.-]+(?:road|rd|cross|highway)\\b)`, 'giu');
      const without = rest.replace(word, ' ');
      if (without !== rest) towns.add(town);
      rest = without;
    }
  }
  return towns;
}

/**
 * The city people would say a pincode is in: "Noida", not "Gautam Buddha Nagar".
 *
 * Undefined when the data cannot tell. A district such as Dharwad holds two
 * towns, and naming the wrong one is worse than naming the district. `picked`
 * is the city the person said they are in: it settles a pincode in one of its
 * districts, unless the areas there name another town.
 */
export function everydayCity(
  place: { pincode: string; district: string; state: string; localities: string[] },
  picked = '',
): string | undefined {
  const cities = CITIES.filter(
    ({ pincode, districts }) =>
      pincode &&
      Object.entries(districts).some(
        ([state, names]) => isSame(state, place.state) && names.some((name) => isSame(name, place.district)),
      ),
  );
  const main = cities.find(({ pincode }) => pincode === place.pincode);
  if (main) return main.names[0];

  const towns = townsNamedIn(place.localities, cities, place.district);
  const chosen = cities.find((city) => namesInState(city).some((name) => isSame(name, picked)))?.names[0];
  if (chosen && (towns.size === 0 || towns.has(chosen))) return chosen;
  if (towns.size === 1) {
    const [town] = towns;
    return isSame(town!, place.district) ? undefined : town;
  }
  return cities.find(
    ({ whole, pincodesFrom }) =>
      whole?.some((name) => isSame(name, place.district)) ||
      (pincodesFrom !== undefined && place.pincode.startsWith(pincodesFrom)),
  )?.names[0];
}

/** A name as it stands in a page's address: "Navi Mumbai" → "navi-mumbai". */
function slugOf(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

/**
 * The one address for each city's page, by state and spelling:
 * "karnataka|bangalore" → "bengaluru". The state is there because Aurangabad
 * is a town of Bihar as well as the old name of Sambhajinagar.
 */
export const CITY_PAGE_SLUGS: Readonly<Record<string, string>> = Object.fromEntries(
  CITIES.filter(({ pincode }) => pincode).flatMap((city) =>
    Object.keys(city.districts).flatMap((state) =>
      namesInState(city).map((name) => [`${state.toLowerCase()}|${slugOf(name)}`, slugOf(city.names[0]!)]),
    ),
  ),
);

/**
 * The shared city an address stands for, whichever spelling it uses; undefined
 * for a town not on the list. An address has no state, so a name that is also a
 * place in another one, such as Bijapur, stands for nothing here.
 */
export function cityForSlug(slug: string): { name: string; slug: string } | undefined {
  const city = CITIES.find((candidate) => candidate.pincode && namesAnywhere(candidate).some((name) => slugOf(name) === slug));
  return city && { name: city.names[0]!, slug: slugOf(city.names[0]!) };
}

/** What a searched city covers: names a person may have typed, and the districts its pincodes are in. */
function expandCity(city: string) {
  const searched = city.trim();
  const key = searched.toLowerCase();
  const isSearched = (name: string) => name.toLowerCase() === key;
  // A pincode or GPS gives a district, not a city: "East" stands for all of
  // Delhi and "Ranga Reddy" for all of Hyderabad, as their names do.
  const matches = CITIES.filter(
    ({ names, pincode, districts }) =>
      names.some(isSearched) || (pincode && Object.values(districts).flat().some(isSearched)),
  );
  const districts = matches.flatMap((match) =>
    Object.entries(match.districts).flatMap(([state, names]) => names.map((name) => ({ name, state }))),
  );

  // Searching a district also finds rows that name a city in it and have no
  // pincode to say so. A region is left out: "Delhi NCR" is not in Gurugram.
  const covered = new Set([key, ...districts.map(({ name }) => name.toLowerCase())]);
  const inside = CITIES.filter(
    (candidate) =>
      candidate.pincode &&
      Object.values(candidate.districts).some((names) => names.some((name) => covered.has(name.toLowerCase()))),
  );

  const typedNames = [
    searched,
    ...[...matches, ...inside].flatMap(({ names }) => names),
    // "East" or "South" on its own says nothing; Delhi's districts match by pincode only.
    ...districts.filter(({ state }) => state !== 'Delhi').map(({ name }) => name),
  ];
  return {
    names: [...new Map(typedNames.map((name) => [name.toLowerCase(), name])).values()],
    districts,
  };
}

/** One of these names in full, in any case, as a Postgres regular expression. */
function anyOf(names: string[]): string {
  return `^(${names.map(escapeRegex).join('|')})$`;
}

/**
 * True when a row is in the city: by the city somebody typed on it, or by the
 * district of its pincode. A row without a pincode still matches on its city.
 *
 * Names nobody searched, such as Aurangabad for Sambhajinagar, can belong to
 * another state's town too. A row with a pincode must be in the right state to
 * match on one of those.
 *
 * All the names go in one regular expression, and the pincodes in one
 * uncorrelated array, so Postgres answers each half with a single index scan
 * (listings_city_trgm_idx OR listings_pincode_idx). One ILIKE per name adds up
 * to more index scans than the planner will accept, and it reads the table.
 */
export function inCity(cityColumn: SQLWrapper, pincodeColumn: SQLWrapper, city: string): SQL {
  const { names, districts } = expandCity(city);
  const searched = city.trim();
  const states = anyOf([...new Set(districts.map(({ state }) => state))]);
  // The searched word itself may be a city or a district, in any state.
  const inState = districts.length
    ? sql` and (gp.state ~* ${states} or gp.district ilike ${escapeLike(searched)})`
    : sql``;
  const nameInState = districts.length
    ? sql` and (${cityColumn} ilike ${escapeLike(searched)} or ${pincodeColumn} is null or exists (
        select 1 from geo.pincodes gp where gp.pincode = ${pincodeColumn} and gp.state ~* ${states}
      ))`
    : sql``;
  return sql`((${cityColumn} ~* ${anyOf(names)}${nameInState}) or ${pincodeColumn} = any (array(
    select gp.pincode from geo.pincodes gp
    where gp.district ~* ${anyOf([searched, ...districts.map(({ name }) => name)])}${inState}
  )))`;
}
