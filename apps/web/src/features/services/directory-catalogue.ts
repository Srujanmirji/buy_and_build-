// Display labels and order are from BuyNBuild-Services-Catalogue.xlsx, Sheet1.
// Tuple values link client labels to existing category IDs or expert profile terms.
export type CatalogueNiche = {
  heading: string;
  choices?: readonly (string | readonly [label: string, value: string])[];
  value?: string;
  extraAllTerms?: readonly string[];
};

type CatalogueSection = { heading: string | null; niches: readonly CatalogueNiche[] };

export const providerCatalogue: readonly CatalogueSection[] = [
  {
    heading: 'BUILD AND REPAIR',
    niches: [
      {
        heading: 'CONSTRUCTION WORKERS',
        choices: [
          'ALL OPTION',
          ['MASON', 'masonry'],
          'GENERAL LABOUR',
          ['TILE/ STONE / FLOORING INSTALLER', 'flooring'],
          ['PAINTER', 'painting'],
          ['PLUMBER', 'plumbers'],
          ['CARPENTER', 'carpenters'],
          ['WELDER', 'fabrication'],
          ['WIRING & ELECRTICIAN', 'electricians'],
          ['POP / FALSE CEILING', 'false_ceiling'],
          'HELPER',
          'BAR BENDER',
          'CONCRETE MIXER OPERATOR',
          'SHUTTERING/CENTRE-WORK LABOUR',
          'EXCAVATOR OPERATOR',
          ['LAND DIGGING', 'earthmoving'],
          ['DEMOLITION WORKER', 'demolition'],
          'SITE CLEANER',
        ],
      },
      {
        heading: 'HOME REPAIRS',
        choices: [
          'ALL OPTION',
          ['WIRING & ELECRTICIAN', 'electricians'],
          ['PLUMBER', 'plumbers'],
          ['PAINTER', 'painting'],
          ['CARPENTER', 'carpenters'],
          ['WELDER', 'fabrication'],
          ['LOCKSMITH', 'lock'],
          'HANDYMAN',
          ['HOME GARDENER', 'gardening'],
          'WINDOW AND CURTAIN REPAIR',
          'GENERAL LABOUR',
          ['GLASS INSTALLER', 'doors_windows'],
          ['WELDER', 'fabrication'],
          'BOREWELL / PUMP REPAIR',
          'SITE CLEANER',
          ['SOLAR TECHNITIAN', 'solar'],
        ],
      },
      {
        heading: 'CONSTRUCTION EQUIPMENTS',
        choices: [
          'ALL OPTION',
          ['EXCAVATOR WITH OPERATOR', 'excavator_services'],
          ['CRANE WITH OPERATOR', 'crane_services'],
          'TRACTOR WITH OPERATOR / DRIVER',
          'TRUCKING WITH OPERATOR / DRIVER',
          ['CONCRETE MIXER WITH OPERATOR', 'concrete_equipment_hire'],
          'GENERATOR WITH OPERATOR',
          ['ROAD ROLLERS WITH OPERATORS', 'compactor_hire'],
        ],
      },
      {
        heading: 'CONSTRUCTION CONTRACTORS',
        extraAllTerms: ['contractors'],
        // Updated Sheet1 (31 contractors). Renamed rows keep their old category so saved
        // listings still match; new rows append, so existing filter ids keep their numbers.
        choices: [
          'ALL OPTION',
          ['ELECTRICAL CONTRACTORS', 'electricians'],
          ['PLUMBING CONTRACTORS', 'plumbers'],
          ['CARPENTRY CONTRACTORS', 'carpenters'],
          ['FLOORING & TILING CONTRACTORS', 'flooring'],
          'FURNITURE CONTRACTORS',
          ['INTERIOR DECORATION CONTRACTORS', 'interiors'],
          ['PAINTING CONTRACTORS', 'painting'],
          ['GROUTING & WATERPROOFING CONTRACTORS', 'waterproofing'],
          'LABOUR CONTRACTORS',
          ['ALUMINIUM PARTITION & WINDOW CONTRACTORS', 'aluminium_fabrication'],
          ['ROOFING & ROOF SHEETING CONTRACTORS', 'roofing'],
          ['POP & FALSE CEILING CONTRACTORS', 'false_ceiling'],
          ['DEMOLITION CONTRACTORS', 'demolition'],
          ['BOREWELL & DRILLING CONTRACTORS', 'borewell_contractors'],
          ['MODULAR KITCHEN CONTRACTORS', 'all_modular_kitchen_services'],
          ['CARPET, CURTAIN & MATTING CONTRACTORS', 'curtain_and_matting_contractors'],
          ['SOLAR ENERGY CONTRACTORS', 'solar'],
          ['ANTI-TERMITE CONTRACTORS', 'anti_termite_contractors'],
          ['PASSAGE PAVING CONTRACTORS', 'passage_pavour_contractors'],
          ['COMPOUND WALL & FENCING CONTRACTORS', 'wall_compound_and_fencing_contractor'],
          ['BUILDING & CONSTRUCTION CONTRACTORS', 'contractors'],
          // Not 'civil_contractors': that is a legacy alias of 'contractors', which would merge the two.
          ['CIVIL CONTRACTORS', 'civil_works_contractors'],
          'DRAINAGE CONTRACTORS',
          ['ELEVATOR CONTRACTORS', 'elevators'],
          ['FABRICATION & WELDING CONTRACTORS', 'fabrication'],
          'FIRE FIGHTING CONTRACTORS',
          ['GARDEN CONTRACTORS', 'landscapers'],
          'PIPELINE CONTRACTORS',
          'ROAD CONSTRUCTION CONTRACTORS',
          'SWIMMING POOL CONSTRUCTION CONTRACTORS',
          'WALLPAPER CONTRACTORS',
        ],
      },
    ],
  },
  {
    heading: 'HOME HYGIENE',
    niches: [
      {
        heading: 'HOUSE KEEPING / CLEANING  MULTI OPTIONAL',
        extraAllTerms: ['cleaning', 'clean_full_home'],
        choices: [
          'ALL OPTION',
          ['BATHROOM / TOILET CLEANING', 'clean_bathroom'],
          'KITCHEN  AND UTENSIL CLEANING',
          ['FURNITURE / SOFA CLEANING', 'clean_sofa'],
          'WASHING AND LAUNDRY',
          'UTENSILS WASHING',
          'SWEEPING, DUSTING WIPING AND MOPPING OCCUPIED HOME',
          'SWEEPING, DUSTING WIPING AND MOPPING EMPTY HOME',
          'GARDEN CLEANER',
          'TERRACE CLEANER',
          'SET BACK CLEANER',
          'WINDOWS AND VENTILATOR CLEANER',
          ['WATER TANK CLEANER', 'clean_tank'],
          ['DRAINAGE CLEANER', 'drainage_cleaning'],
          'CARPET CLEANING',
          'LAUNDRY SERVICES',
          'PACKING AND UN PACKING',
        ],
      },
      {
        heading: 'PACKAGE CLEANING SERVICES',
        extraAllTerms: ['cleaning'],
        choices: ['ALL OPTION', 'B2B'],
      },
      {
        heading: 'PEST CONTROL',
        extraAllTerms: ['pest_control', 'commercial_pest_control', 'residential_pest_control'],
        choices: ['ALL OPTION', 'B2B'],
      },
      {
        heading: 'DOMESTIIC HELP',
        choices: [
          'ALL OPTION',
          'COOK AND SERVICE',
          'BABY CARE',
          'ELDER CARE',
          'PATIENT CARE',
          'HELPER',
          'SECURITY GUARDS',
        ],
      },
      {
        heading: 'PACKERS AND MOVERS',
        value: 'all_packers_and_movers',
      },
    ],
  },
  {
    heading: 'APPLIANCE AND ELECTRONICS REPAIR',
    niches: [
      {
        heading: 'APPLIANCE AND ELECTRONICS REPAIR',
        choices: [
          'ALL OPTION',
          ['AC TECHNICIAN', 'hvac'],
          ['TV TECHNICIAN', 'tv'],
          ['REFRIGERATOR TECHNICIAN', 'refrigerator'],
          ['WASHING MACHINE TECHNICIAN', 'washing_machine'],
          ['WATER PURIFIER TECHNICIAN', 'water_purifier'],
          'GEYSER TECHNICIAN',
          'INVERTER TECHNICIAN',
          ['CCTV TECHNICIAN', 'cctv'],
          'PROJECTOR REPAIR TECHNITIAN',
          'OWEN REPAIR TECHNICIAN',
          ['COMPUTER REPAIR TECHNICIAN', 'computer'],
          ['LAPTOP REPAIR TECHNICIAN', 'laptop'],
          'PRINTER REPAIR TECHNICIAN',
          'NETWORKING REPAIR TECHNICIAN',
          'WATER PUMP REPAIR TECHNICIAN',
          'CHIMNEY REPAIR TECHNICIAN',
          'STOVE REPAIR TECHNICIAN',
          'GRINDER REPAIR TECHNICIAN',
          'OTHER APPLIANCES REPAIR TECHNICIAN',
        ],
      },
      {
        heading: 'APPLIANCE SALES AND SERVICES',
        extraAllTerms: ['appliance_sales_and_services'],
        choices: ['ALL OPTION', 'B2B'],
      },
      {
        heading: 'CABLE AND INTERNET SERVICES',
        extraAllTerms: ['internet_service_providers', 'wifi_internet_service_providers'],
        choices: ['ALL OPTION', 'B2B'],
      },
      {
        heading: 'SECURITY, CCTV SALES AND SERVICES',
        extraAllTerms: ['cctv', 'security_services'],
        choices: [
          'ALL OPTION',
          'CCTV B2B',
          ['SECURITY GUARDS', 'security_services'],
          ['BODY GUARDS', 'bodyguards'],
        ],
      },
    ],
  },
  {
    heading: 'EVENTS',
    niches: [
      {
        heading: 'FLORIST',
      },
      {
        heading: 'PHOTOGRAPHY',
      },
      {
        heading: 'LIGHTINGS',
      },
      {
        heading: 'EVENT ORGANISERS',
      },
      {
        heading: 'BANQUET HALLS',
      },
      {
        heading: 'CATERING SERVICES',
      },
      {
        heading: 'DECORATORS',
      },
      {
        heading: 'SOUND SYSTEMS',
      },
      {
        heading: 'BEUTY MAKEOVER',
      },
    ],
  },
  {
    heading: 'TRAVEL',
    niches: [
      {
        heading: 'RENT AND HIRE',
      },
      {
        heading: 'INSURANCE',
      },
    ],
  },
  {
    heading: null,
    niches: [
      {
        heading: 'AUTOMOBILE/VEHICLE SERVICES',
      },
      {
        heading: 'BOOK TICKETS',
      },
    ],
  },
];

export const expertCatalogue: readonly CatalogueSection[] = [
  {
    heading: 'BUILD AND REPAIR',
    niches: [
      {
        heading: 'EXPERT CONSULTANTS',
        choices: [
          'ALL OPTION',
          ['CIVIL ENGINEERS', 'Civil Engineer'],
          ['ARCHITECTS', 'Architect'],
          ['PROPERTY VALUATOR', 'Valuation Engineer'],
          'LEGAL / COMPLIANCE CONSULTANT',
          ['SITE SUPERVISORS', 'Site Engineer'],
          ['SURVEYOR', 'Quantity Surveyor'],
          'GEOTECHNICAL ENGINEER',
          'STRUCTURAL ENGINEER',
          'HVAC SPECIALIST',
          ['HEALTH / SAFETY OFFICER', 'Safety Officer (HSE Engineer)'],
          ['VASTU CONSULTANT', 'Vastu Shastra Consultant'],
          ['SPACE PLANNING 2D 3D VISUALIZATION EXPERT', 'Space Planning & 3D Visualization'],
          ['INTERIOR DESIGNERS', 'Interior Designer'],
          ['AUDITORS', 'Construction Auditor'],
          'CHARTERED ACCOUNTANTS',
          'TAX CONSULTANTS',
          'ASTROLOGERS',
        ],
      },
    ],
  },
];

const slug = (label: string) =>
  label
    .toLowerCase()
    .replaceAll('&', ' and ')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');

function buildFilters(catalogue: readonly CatalogueSection[], expert: boolean) {
  return catalogue.map((section) => ({
    ...section,
    niches: section.niches.map((niche) => {
      const id = slug(niche.heading);
      const choices = niche.choices ?? [niche.heading];
      const numbered = choices.map((choice, index) => {
        const [label, value] = typeof choice === 'string' ? [choice, undefined] : choice;
        return {
          id: `${id}:${index + 1}`,
          label,
          all: label === 'ALL OPTION',
          terms: expert
            ? [label, ...(value ? [value] : [])]
            : [
                value ??
                  niche.value ??
                  (label === 'B2B' || label === 'CCTV B2B' ? `${id}_b2b` : slug(label)),
              ],
        };
      });
      // Sheet1 repeats a row (WELDER). Show it once; drop it after numbering so shared links keep their ids.
      const options = numbered.filter(
        (option, index) => numbered.findIndex(({ label }) => label === option.label) === index,
      );
      const allTerms = options.filter((option) => !option.all).flatMap((option) => option.terms);
      return {
        ...niche,
        id,
        options: options.map((option) =>
          option.all ? { ...option, terms: [...allTerms, ...(niche.extraAllTerms ?? [])] } : option,
        ),
      };
    }),
  }));
}

export const providerFilters = buildFilters(providerCatalogue, false);
export const expertFilters = buildFilters(expertCatalogue, true);

export function filterValues(value: string | null) {
  return value?.split(',').filter(Boolean) ?? [];
}

export function directorySearchTerms(params: URLSearchParams, expert: boolean) {
  const selection = new Set(filterValues(params.get('serviceFilter')));
  const catalogue = expert ? expertFilters : providerFilters;
  const terms = catalogue.flatMap(({ niches }) =>
    niches.flatMap(({ options }) =>
      options.filter(({ id }) => selection.has(id)).flatMap(({ terms }) => terms),
    ),
  );
  return [...new Set([...filterValues(params.get(expert ? 'type' : 'category')), ...terms])];
}
