import openpyxl, collections, csv, re, sys

SRC = "/Users/srujanmirji/Downloads/Competitor Products & Price Range Master Database.xlsx"
OUT = "/private/tmp/claude-501/-Users-srujanmirji-Documents-BNB/fedbc502-6b75-4969-a811-1fb46f957acb/scratchpad/products-for-review.csv"

# Rows that are categories, navigation crumbs or brand lists, not products.
NON_PRODUCT_SOURCE = {'arch_crawl_Categories','arch_crawl_Navigation','CATEGORY_MASTER','BRANDS'}

# Not materials at all — services and property. A materials catalogue must not carry these.
NOT_MATERIALS = {
    'Services','Real Estate','Residential','Commercial','Turnkey Residential','Turnkey Construction',
    'Labour & Crews','Civil & Structural Crews','MEP Labor Services','MEP Repairs & Labor',
    'Contractor Services','General Civil Contractors','Finishing & Interior Crews',
    'Architectural & Design','Relocation & Logistics','Civil & Repair',
}

CATEGORY_MAP = {
    'Cement & Binders':'cement','Ready-Mix Concrete':'cement','Ready-Mix Concrete (RMC)':'cement',
    'Civil Materials':'cement','Walling Solutions':'cement','Bulk Commodities':'cement',
    'Building Materials':'cement','Civil & Structural Supplies':'cement',

    'Steel & Metals':'steel','TMT Rebars':'steel','TMT Rebars & Construction Steel':'steel',
    'Mild Steel':'steel','Structural Steel':'steel','Steel, Iron & Alloys':'steel',
    'Flat Steel Products':'steel','JSW NeoSteel Fe 550D TMT Bar':'steel',

    'Wood & Panels':'plywood','Plywood':'plywood','Plywood & Structural Boards':'plywood',
    'Laminates':'plywood','Engineered Wood Boards':'plywood','Wood, Boards & Joinery':'plywood',
    'Interiors & Joinery':'plywood','Khidki Gold Plus BWP 710 Plywood':'plywood',
    'Action Tesa HDHMR Board':'plywood',

    'Paints':'paints','Architectural Paints':'paints','Paints & Finishes':'paints','Finishes':'paints',

    'Electrical':'electrical','Electrical Wires & Switches':'electrical','Electrical Wires':'electrical',

    'Plumbing':'plumbing','Piping & Plumbing':'plumbing','Plumbing & Piping':'plumbing',
    'Ceramic Sanitaryware':'plumbing','Astral CPVC Pro SDR 11 Pipe':'plumbing',

    'Hardware':'hardware','Power Tools':'hardware','Construction Chemicals':'hardware',
    'Industrial Chemicals':'hardware','Safety & PPE':'hardware',

    'Bath Fittings':'kitchen_bath','Ceramics & Tiles':'kitchen_bath','Tiles':'kitchen_bath',
    'Tiles & Surfaces':'kitchen_bath','Interiors':'kitchen_bath','Flooring & Surfaces':'kitchen_bath',
    'Ceramics & Surfaces':'kitchen_bath','Kajaria Statuario Gold PGVT':'kitchen_bath',
}

# "Plumbing & Electrical" is a merged bucket — 550 rows — so split it on what the row says.
# 887 rows are numbered placeholders — "BuildersMART Product 1" … brand "Various",
# specification "Standard Spec". Padding to reach a headline count, not products.
PLACEHOLDER = re.compile(r'\bproduct\s+\d+\s*$', re.I)

ELEC = re.compile(r'wire|cable|switch|mcb|socket|led|lamp|light|luminaire|fan|conduit|db\b|distribution board|starter|motor|inverter|solar|electric', re.I)
PLUMB = re.compile(r'pipe|cpvc|upvc|ppr|tap|faucet|valve|tank|basin|sink|closet|wc\b|shower|sanitary|bath|flush|trap|bend|elbow|tee\b|socket weld|plumb', re.I)

def split_merged(row):
    text = ' '.join(str(row.get(k) or '') for k in ('Product_Name','Subcategory','Product_Type','Specification'))
    e, p = len(ELEC.findall(text)), len(PLUMB.findall(text))
    if p > e: return 'plumbing'
    if e > p: return 'electrical'
    return None

# Their unverified prices are baked into some product names —
# "JSW One Fe550 TMT Rebar 16mm Bundle (Rs54200/MT)". Those figures are the ones
# workbook B contradicts and the cited page does not show at all, so they must not
# travel into our catalogue as part of a name.
PRICE_IN_NAME = re.compile(r'\s*\((?:[^()]*(?:\u20b9|rs\.?\s*\d)[^()]*)\)', re.I)

# The sheet's own Category column puts TMT rebar under "Building Materials".
# The product name is the more reliable signal, so it wins and the column is
# only a fallback.
BY_NAME = [
    ('steel',        re.compile(r'\btmt\b|rebar|\bfe\s?\d{3}|binding wire|structural steel|\bhr (?:sheet|coil)|\bms\b|angle|channel|joist|girder|\bbeam\b', re.I)),
    ('cement',       re.compile(r'cement|concrete|\brmc\b|aac block|\bopc\b|\bppc\b|\bfly ?ash\b|mortar|\bsand\b|aggregate|\bbricks?\b|\bblocks?\b', re.I)),
    ('plywood',      re.compile(r'plywood|\bply\b|\bmdf\b|\bhdhmr\b|particle board|laminate|veneer|block ?board|\bwpc\b|\bpvc board', re.I)),
    ('paints',       re.compile(r'paint|emulsion|primer|enamel|distemper|putty|varnish|\bcoating', re.I)),
    ('electrical',   re.compile(r'\bwire\b|cable|switch|socket|\bmcb\b|\brccb\b|\bled\b|lamp|luminaire|\bfan\b|conduit|distribution board|inverter|\bsolar\b', re.I)),
    ('plumbing',     re.compile(r'\bpipe\b|cpvc|upvc|\bppr\b|faucet|\btap\b|\bvalve\b|water tank|wash ?basin|water closet|\bwc\b|cistern|sanitary|\bshower\b|\bbend\b|\belbow\b', re.I)),
    ('kitchen_bath', re.compile(r'\btile\b|\btiles\b|vitrified|ceramic|granite|marble|\bpgvt\b|\bgvt\b|sink|kitchen|bath|sanitaryware|flooring', re.I)),
    ('hardware',     re.compile(r'adhesive|sealant|waterproof|hinge|\bscrew\b|\bnail\b|fastener|\bbolt\b|drill|\bsaw\b|power tool|\bhelmet\b|safety|\block\b|handle', re.I)),
]

def category_from_name(name):
    for slug, pattern in BY_NAME:
        if pattern.search(name):
            return slug
    return None

wb = openpyxl.load_workbook(SRC, data_only=True)
ws = wb["Calc_Data"]
rows = list(ws.values); hdr = list(rows[0])
data = [dict(zip(hdr, r)) for r in rows[1:] if any(v is not None for v in r)]

stats = collections.Counter()
stats['rows in file'] = len(data)

# Names that appear as a Category value somewhere are category headings, not products.
category_words = {str(d.get('Category')).strip().lower() for d in data if d.get('Category')}

kept, unmapped = [], collections.Counter()
for d in data:
    if d.get('Source_Record') in NON_PRODUCT_SOURCE:
        stats['dropped: category/nav/brand row'] += 1; continue
    cat = str(d.get('Category') or '').strip()
    if cat in NOT_MATERIALS:
        stats['dropped: service or property, not a material'] += 1; continue
    name = str(d.get('Product_Name') or '').strip()
    if not name:
        stats['dropped: no name'] += 1; continue
    if PLACEHOLDER.search(name):
        stats['dropped: fabricated placeholder name'] += 1; continue
    if name.lower() in category_words:
        stats['dropped: name is a category heading'] += 1; continue

    name = PRICE_IN_NAME.sub('', name).strip()
    slug = category_from_name(name) or CATEGORY_MAP.get(cat) or (
        split_merged(d) if cat == 'Plumbing & Electrical' else None)
    if slug is None:
        unmapped[cat] += 1
        stats['dropped: category does not map'] += 1; continue

    kept.append({
        'name': name,
        'brand': '' if str(d.get('Brand') or '').strip() in ('-', 'Various', 'Generic') else str(d.get('Brand')).strip(),
        'category': slug,
        'specification': str(d.get('Specification') or '').strip().replace('Standard Spec',''),
        'unit': str(d.get('Unit') or '').strip(),
        'seen_on': str(d.get('Competitor') or '').strip(),
        'their_category': cat,
    })

# One row per product. Keep the fullest specification we saw for it.
best = {}
for r in kept:
    key = (r['name'].lower(), r['brand'].lower())
    if key not in best or len(r['specification']) > len(best[key]['specification']):
        best[key] = r
final = sorted(best.values(), key=lambda r: (r['category'], r['brand'], r['name']))
stats['duplicates merged'] = len(kept) - len(final)

with open(OUT, 'w', newline='') as f:
    w = csv.DictWriter(f, fieldnames=['name','brand','category','unit','specification','seen_on','their_category'])
    w.writeheader(); w.writerows(final)

print("=== what happened to 2,008 rows ===")
for k, v in stats.items(): print(f"{v:6d}  {k}")
print(f"{len(final):6d}  KEPT, deduplicated")
print()
print("=== kept, by our category ===")
for k, v in collections.Counter(r['category'] for r in final).most_common():
    print(f"{v:6d}  {k}")
print()
print("=== categories I could not map (dropped) ===")
for k, v in unmapped.most_common(10): print(f"{v:6d}  {k}")
print(f"\nwritten: {OUT}")
