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
  },
  { names: ['Gurugram', 'Gurgaon'], pincode: '122001', districts: { Haryana: ['Gurugram'] } },
  { names: ['Noida'], pincode: '201301', districts: { 'Uttar Pradesh': ['Gautam Buddha Nagar'] } },
  { names: ['Greater Noida'], pincode: '201310', districts: { 'Uttar Pradesh': ['Gautam Buddha Nagar'] } },
  { names: ['Kanpur'], pincode: '208001', districts: { 'Uttar Pradesh': ['Kanpur Nagar'] } },
  { names: ['Prayagraj', 'Allahabad'], pincode: '211001', districts: { 'Uttar Pradesh': ['Prayagraj'] } },
  { names: ['Varanasi', 'Banaras', 'Benares'], pincode: '221001', districts: { 'Uttar Pradesh': ['Varanasi'] } },
  { names: ['Mohali'], pincode: '160062', districts: { Punjab: ['S.a.s Nagar'] } },

  { names: ['Bengaluru', 'Bangalore'], pincode: '560001', districts: { Karnataka: ['Bengaluru Urban', 'Bengaluru Rural'] } },
  { names: ['Hubballi', 'Hubli', 'Huballi', 'Hubballi-Dharwad', 'Hubli-Dharwad'], pincode: '580020', districts: { Karnataka: ['Dharwad'] } },
  { names: ['Mysuru', 'Mysore'], pincode: '570001', districts: { Karnataka: ['Mysuru'] } },
  { names: ['Belagavi', 'Belgaum'], pincode: '590001', districts: { Karnataka: ['Belagavi'] } },
  { names: ['Mangaluru', 'Mangalore'], pincode: '575001', districts: { Karnataka: ['Dakshina Kannada'] } },
  { names: ['Kalaburagi', 'Gulbarga'], pincode: '585101', districts: { Karnataka: ['Kalaburagi'] } },
  { names: ['Shivamogga', 'Shimoga'], pincode: '577201', districts: { Karnataka: ['Shivamogga'] } },
  { names: ['Ballari', 'Bellary'], pincode: '583101', districts: { Karnataka: ['Ballari'] } },
  { names: ['Vijayapura', 'Bijapur'], pincode: '586101', districts: { Karnataka: ['Vijayapura'] } },
  { names: ['Tumakuru', 'Tumkur'], pincode: '572101', districts: { Karnataka: ['Tumakuru'] } },
  { names: ['Davangere', 'Davanagere'], pincode: '577001', districts: { Karnataka: ['Davangere'] } },

  { names: ['Mumbai', 'Bombay'], pincode: '400001', districts: { Maharashtra: ['Mumbai', 'Mumbai Suburban'] } },
  { names: ['Navi Mumbai'], pincode: '400703', districts: { Maharashtra: ['Thane'] } },
  { names: ['Pune', 'Poona'], pincode: '411001', districts: { Maharashtra: ['Pune'] } },
  { names: ['Nashik', 'Nasik'], pincode: '422001', districts: { Maharashtra: ['Nashik'] } },
  {
    names: ['Chhatrapati Sambhajinagar', 'Sambhajinagar'],
    pincode: '431001',
    districts: { Maharashtra: ['Aurangabad'] },
  },
  { names: ['Ahilyanagar'], pincode: '414001', districts: { Maharashtra: ['Ahmednagar'] } },
  { names: ['Panaji', 'Panjim'], pincode: '403001', districts: { Goa: ['North Goa'] } },
  { names: ['Ahmedabad'], pincode: '380001', districts: { Gujarat: ['Ahmadabad'] } },
  { names: ['Vadodara', 'Baroda'], pincode: '390001', districts: { Gujarat: ['Vadodara'] } },

  // Kukatpally and Miyapur are in Medchal Malkajgiri, L B Nagar in Ranga Reddy.
  {
    names: ['Hyderabad'],
    pincode: '500001',
    districts: { Telangana: ['Hyderabad', 'Medchal Malkajgiri', 'Ranga Reddy'] },
  },
  { names: ['Secunderabad'], pincode: '500003', districts: { Telangana: ['Hyderabad'] } },
  { names: ['Warangal'], pincode: '506002', districts: { Telangana: ['Warangal', 'Hanumakonda'] } },
  { names: ['Visakhapatnam', 'Vizag'], pincode: '530001', districts: { 'Andhra Pradesh': ['Visakhapatanam'] } },
  { names: ['Vijayawada'], pincode: '520001', districts: { 'Andhra Pradesh': ['Ntr'] } },
  { names: ['Tirupati'], pincode: '517501', districts: { 'Andhra Pradesh': ['Tirupati', 'Chittoor'] } },
  { names: ['Rajahmundry', 'Rajamahendravaram'], pincode: '533101', districts: { 'Andhra Pradesh': ['East Godavari'] } },
  { names: ['Nellore'], pincode: '524001', districts: { 'Andhra Pradesh': ['Spsr Nellore'] } },
  { names: ['Chennai', 'Madras'], pincode: '600001', districts: { 'Tamil Nadu': ['Chennai'] } },
  { names: ['Tiruchirappalli', 'Trichy'], pincode: '620001', districts: { 'Tamil Nadu': ['Tiruchirappalli'] } },
  { names: ['Puducherry', 'Pondicherry'], pincode: '605001', districts: { Puducherry: ['Pondicherry'] } },
  { names: ['Kochi', 'Cochin'], pincode: '682001', districts: { Kerala: ['Ernakulam'] } },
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

/** Cities with a name starting with what was typed: "Bang" and "bengal" both find Bengaluru. */
export function citiesStartingWith(typed: string): Array<{ name: string; pincode: string }> {
  const prefix = typed.trim().toLowerCase();
  return CITIES.flatMap(({ names, offeredFor = [], pincode }) =>
    pincode && [...names, ...offeredFor].some((name) => name.toLowerCase().startsWith(prefix))
      ? [{ name: names[0]!, pincode }]
      : [],
  );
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
  return `^(${names.map((name) => name.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')).join('|')})$`;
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
