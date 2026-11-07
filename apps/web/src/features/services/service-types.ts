import { canonicalServiceType } from '@buybuild/contracts/service-taxonomy';

/** Service groups transcribed from the supplied service-menu references. */
export const serviceGroups = [
  [
    'Civil Contractors',
    [
      'Carpentry Contractors',
      'Civil Contractors',
      'Flooring Contractors',
      'Furniture Contractors',
      'Plumbing Contractors',
    ],
  ],
  [
    'Borewell Contractors',
    [
      'Borewell Contractors',
      'Borewell Cleaning Services',
      'Borewell Scanning Contractors',
      'Borewell Drilling Services',
    ],
  ],
  [
    'Contractors',
    [
      'Contractors',
      'Contractors for Interior',
      'Painting Contractors',
      'Waterproofing Contractors',
      'Labour Contractors',
      'Builders',
      'Aluminium Partition Contractors',
      'Aluminium Sliding Window Contractors',
      'Roofing Contractors',
      'Sliding Window Contractors',
      'Gypsum False Ceiling Contractors',
      'Granite Laying Contractors',
      'POP Contractors',
      'POP False Ceiling Contractors',
      'POP Contractors for Residential',
      'Painting Contractors for Residential',
      'PVC False Ceiling Contractors',
    ],
  ],
  ['House Keeping', ['Cooks', 'Maids', 'Drivers', 'Laundry Services', 'Cleaning Services']],
  [
    'Interior Designers',
    [
      'Architects',
      'Residence',
      'Commercial',
      'Interior Decorators',
      'Interior Furnishing Contractors',
      'Interior Designer Institutes',
      'Interior Decorators for Residences',
      'Interior Decorators for Modular Kitchen',
      'Interior Designers for Modular Kitchen',
      'Interior Architects',
      'Painting Contractors for Interior',
    ],
  ],
  [
    'Internet',
    [
      'Internet Service Providers',
      'Web Designers',
      'Cyber Cafes',
      'Wifi Internet Service Providers',
    ],
  ],
  [
    'Modular Kitchen',
    [
      'All Modular Kitchen Services',
      'Chimneys',
      'Cabinets',
      'Gas Stoves',
      'Built In Hobs',
      'Shutters',
      'U Shaped Kitchen',
    ],
  ],
  [
    'Packers & Movers',
    [
      'All Packers & Movers',
      'Local Movers',
      'National Movers',
      'International Movers',
      'Movers for Automobile',
      'Movers for Commercial',
      'Transporters',
    ],
  ],
  ['Pest Control', ['Pest Control', 'Commercial Pest Control', 'Residential Pest Control']],
  [
    'Rent & Hire',
    [
      'Car on Rent',
      'Costumes on Rent',
      'Tempos on Rent',
      'Mini Bus on Rent',
      'AC on Rent',
      'Furniture on Rent',
    ],
  ],
  [
    'Repairs & Services',
    [
      'AC',
      'Car',
      'Computer',
      'Laptop',
      'Mobile Phone',
      'Motorcycle',
      'Refrigerator',
      'TV',
      'Washing Machine',
      'Water Purifier',
    ],
  ],
  [
    'Security & CCTV',
    ['Bodyguards', 'CCTV Camera', 'Hire Detectives', 'Lock', 'Security Services'],
  ],
] as const;

export const serviceTypeValue = (label: string) =>
  label
    .toLowerCase()
    .replaceAll('&', 'and')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');

/** Existing provider category IDs stay stable when their filters move into niches. */
export const nicheServices: Record<string, { value: string; label: string }[]> = {
  'Civil Contractors': [
    { value: 'contractors', label: 'Civil contractor' },
    { value: 'masonry', label: 'Mason' },
    { value: 'plumbers', label: 'Plumber' },
    { value: 'carpenters', label: 'Carpenter' },
    { value: 'flooring', label: 'Tile setter' },
    { value: 'marble_installers', label: 'Marble installer' },
    { value: 'demolition', label: 'Demolition services' },
  ],
  Contractors: [
    { value: 'painting', label: 'Painter' },
    { value: 'waterproofing', label: 'Waterproofing applicator' },
    { value: 'false_ceiling', label: 'False ceiling installer' },
    { value: 'pop_installers', label: 'POP installer' },
    { value: 'fabrication', label: 'Metal fabricator' },
    { value: 'roofing', label: 'Roofing' },
    { value: 'aluminium_fabrication', label: 'Aluminium fabricator' },
    { value: 'doors_windows', label: 'Glass window installer' },
  ],
  'House Keeping': [
    { value: 'cleaning', label: 'Cleaner / Housekeeping staff' },
    { value: 'clean_full_home', label: 'Deep home cleaning' },
    { value: 'clean_bathroom', label: 'Bathroom cleaning' },
    { value: 'clean_sofa', label: 'Sofa cleaning' },
    { value: 'clean_tank', label: 'Water tank cleaning' },
  ],
  'Electrical Services': [
    { value: 'electricians', label: 'Electrician / Electrical contractor' },
    { value: 'earthing_installation', label: 'Earthing installation' },
    { value: 'earthing_testing', label: 'Earthing testing & maintenance' },
    { value: 'chemical_earthing', label: 'Chemical earthing' },
    { value: 'lightning_protection', label: 'Lightning protection installation' },
  ],
  'Construction Machinery & Equipment': [
    { value: 'excavator_services', label: 'Excavator / backhoe services' },
    { value: 'earthmoving', label: 'Earthmoving & site levelling' },
    { value: 'crane_services', label: 'Crane & lifting services' },
    { value: 'concrete_equipment_hire', label: 'Concrete mixer & pump hire' },
    { value: 'compactor_hire', label: 'Compactor & roller hire' },
    { value: 'machinery_maintenance', label: 'Construction machinery repair & maintenance' },
  ],
  'Interior Designers': [{ value: 'interiors', label: 'Interior contractor' }],
  'Pest Control': [{ value: 'pest_control', label: 'Pest control technician' }],
  'Repairs & Services': [
    { value: 'hvac', label: 'HVAC technician' },
    { value: 'elevators', label: 'Elevator services' },
  ],
  'Security & CCTV': [{ value: 'cctv', label: 'CCTV technician' }],
  'Gardening & Landscaping': [
    { value: 'gardening', label: 'Gardener' },
    { value: 'landscapers', label: 'Landscaper' },
  ],
  'Solar Services': [{ value: 'solar', label: 'Solar technician' }],
};

/**
 * Building work leads the filter: this is a construction marketplace first.
 * Every other group still follows, in its original order.
 */
const constructionFirst = [
  'Civil Contractors',
  'Contractors',
  'Borewell Contractors',
  'Interior Designers',
  'Modular Kitchen',
  'Solar Services',
  'Electrical Services',
  'Construction Machinery & Equipment',
];
const filterRank = (heading: string) => {
  const rank = constructionFirst.indexOf(heading);
  return rank === -1 ? constructionFirst.length : rank;
};

export const groupedServiceOptions = [
  ...serviceGroups.map(([heading, labels]) => ({
    heading,
    options: [
      ...(nicheServices[heading] ?? []),
      ...labels.map((label) => ({ value: serviceTypeValue(label), label })),
    ]
      .map((option) => ({ ...option, value: canonicalServiceType(option.value) }))
      .filter(
        (option, index, all) => all.findIndex((item) => item.value === option.value) === index,
      ),
  })),
  ...[
    'Gardening & Landscaping',
    'Solar Services',
    'Electrical Services',
    'Construction Machinery & Equipment',
  ].map((heading) => ({
    heading,
    options: nicheServices[heading] ?? [],
  })),
]
  .sort((a, b) => filterRank(a.heading) - filterRank(b.heading))
  // One checkbox per filter value. "Contractors" in the Contractors group and
  // "Civil contractor" both mean `contractors`; two boxes for it ticked and
  // unticked together. The first group keeps it.
  .map((group, index, groups) => ({
    ...group,
    options: group.options.filter(
      (option) =>
        !groups
          .slice(0, index)
          .some((earlier) => earlier.options.some((item) => item.value === option.value)),
    ),
  }));

export const expertSpecializations = [
  'Residential',
  'Commercial',
  'Industrial',
  'Hospitality',
  'Healthcare',
  'Residential Construction',
  'Commercial Construction',
  'Renovation & Redevelopment',
  'Turnkey Construction Projects',
  'Residential Interior Design',
  'Commercial & Office Interiors',
  'Modular Kitchen Design',
  'Space Planning & 3D Visualization',
  'Furniture & Lighting Design',
  'Vastu',
  'Sustainable',
];
