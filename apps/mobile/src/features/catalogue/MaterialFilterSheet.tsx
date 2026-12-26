import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { CatalogueFacet, CatalogueFacets } from '@buybuild/contracts/types';
import { RefreshError } from '@/features/estate/RefreshError';
import { useLocation } from '@/features/location/locationStore';
import { LoadProblem } from '@/features/marketplace/LoadProblem';
import { PincodeSheet } from '@/features/marketplace/PincodeSheet';
import { Button } from '@/features/ui/Button';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { cleanNumber, groupIndian } from '@/features/ui/numberText';
import { Sheet } from '@/features/ui/Sheet';
import { TextField } from '@/features/ui/TextField';
import { ToggleRow } from '@/features/ui/ToggleRow';
import { radius, textStyles } from '@/lib/theme';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import { FilterOptions } from './FilterOptions';
import {
  NO_CHOICES,
  bagName,
  isBackwards,
  productCount,
  sendableBrands,
  toggled,
  toggledType,
  withTicked,
  type ShelfChoices,
} from './materialFilters';
import { useFacets, useShelfCount } from './useCatalogue';

/** Digits of a rupee bound, as the website allows. */
const PRICE_DIGITS = 9;
const BACKWARDS = 'The lowest price is above the highest.';

export interface MaterialFilterSheetProps {
  isVisible: boolean;
  q: string;
  category: string | null;
  /** What is being narrowed: "Cement". */
  name: string;
  choices: ShelfChoices;
  onApply: (next: ShelfChoices) => void;
  onClose: () => void;
}

/**
 * Material search's filters, in a sheet over it.
 * Edits are a draft until "Show N products", so Close really cancels, and the
 * counts are the API's own for the draft. Sort has its own sheet.
 */
export function MaterialFilterSheet({
  isVisible,
  q,
  category,
  name,
  choices,
  onApply,
  onClose,
}: MaterialFilterSheetProps) {
  const c = useColors();
  const { pincode } = useLocation();
  const [draft, setDraft] = useState(choices);
  // What is typed; it joins the draft when the field is left, so no key press is a request.
  const [price, setPrice] = useState({ minPrice: choices.minPrice, maxPrice: choices.maxPrice });
  const [isPickingPincode, setPickingPincode] = useState(false);
  const [wasVisible, setWasVisible] = useState(isVisible);
  // Each opening starts from the search, not from a draft that was closed.
  if (isVisible !== wasVisible) {
    setWasVisible(isVisible);
    if (isVisible) {
      setDraft(choices);
      setPrice({ minPrice: choices.minPrice, maxPrice: choices.maxPrice });
    }
  }
  const search = { q, category, choices: draft };
  const facets = useFacets(search, isVisible);
  const count = useShelfCount(search, isVisible);
  useAnnounce(isVisible && pincode !== null && isBackwards(price) ? BACKWARDS : '');
  // The last name seen for each brand and seller, for a ticked one an answer leaves out.
  const [seen, setSeen] = useState<{ from?: CatalogueFacets; names: Record<string, string> }>({
    names: {},
  });
  if (facets.data && facets.data !== seen.from) {
    const { brands, sellers } = facets.data;
    const named = [
      ...brands.map((each) => [each.slug, each.name] as const),
      ...sellers.map((each) => [each.id, each.name] as const),
    ];
    setSeen({ from: facets.data, names: { ...seen.names, ...Object.fromEntries(named) } });
  }

  const set = (next: Partial<ShelfChoices>) => setDraft((current) => ({ ...current, ...next }));
  const keepPrice = () => {
    if (!isBackwards(price)) set(price);
  };
  const clear = () => {
    setDraft({ ...NO_CHOICES, sort: choices.sort });
    setPrice({ minPrice: '', maxPrice: '' });
  };
  // A price still being typed is not in the count yet, so the button claims none.
  const isAhead = price.minPrice !== draft.minPrice || price.maxPrice !== draft.maxPrice;
  const total =
    !isAhead && count.data !== undefined && Number.isFinite(count.data) ? count.data : undefined;

  return (
    <Sheet
      isVisible={isVisible}
      title="Filters"
      onClose={onClose}
      footer={
        <View style={styles.footer}>
          <Button label="Clear all" variant="secondary" onPress={clear} />
          <View style={styles.show}>
            <Button
              label={total === undefined ? 'Show results' : `Show ${productCount(total)}`}
              onPress={() => onApply({ ...draft, ...price })}
              disabled={isBackwards(price)}
              isLoading={count.isFetching && total === undefined}
            />
          </View>
        </View>
      }
    >
      <View style={styles.content}>
        <Text style={[textStyles.note, { color: c.muted }]}>
          {pincode ? `${name} near ${pincode}` : name}
        </Text>
        {!facets.error ? null : facets.data ? (
          <RefreshError message={facets.error.message} onRetry={() => void facets.refetch()} />
        ) : (
          <LoadProblem
            error={facets.error}
            title="Couldn’t load the filters"
            onRetry={() => void facets.refetch()}
          />
        )}
        {facets.isPending ? (
          <LoadingSkeleton label="Loading filters" variant="row" count={3} />
        ) : null}
        {facets.data ? (
          <Types facets={facets.data} category={category} draft={draft} set={set} />
        ) : null}

        {pincode === null ? (
          <Section title="Price">
            <Text style={[textStyles.body, { color: c.ink }]}>
              Prices depend on which sellers serve your pincode. Set it to filter by price, seller
              and stock.
            </Text>
            <Button
              label="Set pincode"
              variant="secondary"
              onPress={() => setPickingPincode(true)}
            />
          </Section>
        ) : (
          <View style={styles.section}>
            <View style={styles.prices}>
              {(['minPrice', 'maxPrice'] as const).map((bound) => (
                <View key={bound} style={styles.price}>
                  <TextField
                    label={bound === 'minPrice' ? 'Price from' : 'Price to'}
                    placeholder={bound === 'minPrice' ? '0' : 'Any'}
                    prefix="₹"
                    keyboardType="number-pad"
                    value={groupIndian(price[bound])}
                    onChangeText={(text) =>
                      setPrice((current) => ({
                        ...current,
                        [bound]: cleanNumber(text, false).slice(0, PRICE_DIGITS),
                      }))
                    }
                    onBlur={keepPrice}
                    hasError={isBackwards(price)}
                  />
                </View>
              ))}
            </View>
            {isBackwards(price) ? (
              <Text
                style={[textStyles.note, { color: c.danger }]}
                accessibilityRole="alert"
                accessibilityLiveRegion="polite"
              >
                {BACKWARDS}
              </Text>
            ) : (
              <Text style={[textStyles.note, { color: c.muted }]}>
                For one unit, including GST.
              </Text>
            )}
          </View>
        )}

        {facets.data ? (
          <Section title="Brand">
            <FilterOptions
              question="Brand"
              searchLabel="Search brands"
              none="No brands here yet."
              options={withTicked(
                sendableBrands(facets.data.brands).map((brand) => ({ ...brand, id: brand.slug })),
                draft.brands,
                (slug) => seen.names[slug] ?? slug,
              )}
              chosen={draft.brands}
              onToggle={(slug) => set({ brands: toggled(draft.brands, slug) })}
            />
          </Section>
        ) : null}

        {facets.data && pincode !== null ? (
          <Section title="Seller">
            <FilterOptions
              question="Seller"
              none="No sellers serve this pincode yet."
              options={withTicked(
                facets.data.sellers,
                draft.sellers,
                (id) => seen.names[id] ?? 'Seller',
              )}
              chosen={draft.sellers}
              onToggle={(id) => set({ sellers: toggled(draft.sellers, id) })}
            />
          </Section>
        ) : null}

        {pincode === null ? null : (
          <View style={[styles.card, { backgroundColor: c.page }]}>
            <ToggleRow
              label="In stock only"
              detail="Hide what shops have run out of"
              isOn={draft.inStock}
              onChange={(inStock) => set({ inStock })}
            />
          </View>
        )}
      </View>
      {/* Inside this sheet, or iPhone would not show it over it. */}
      <PincodeSheet isVisible={isPickingPincode} onClose={() => setPickingPincode(false)} />
    </Sheet>
  );
}

interface TypesProps {
  facets: CatalogueFacets;
  category: string | null;
  draft: ShelfChoices;
  set: (next: Partial<ShelfChoices>) => void;
}

/** The chosen category's sub-categories, then the types inside whichever of them is ticked. */
function Types({ facets, category, draft, set }: TypesProps) {
  const subs = facets.categories.find((each) => each.slug === category)?.subcategories ?? [];
  if (subs.length === 0) return null;
  const toggle = (sub: CatalogueFacet, slug: string) =>
    set({ types: toggledType(draft.types, sub, slug) });
  const opened = subs.filter((sub) => {
    const inside = sub.subcategories ?? [];
    return inside.length > 0 && [sub, ...inside].some((each) => draft.types.includes(each.slug));
  });

  return (
    <>
      <Section title="Type">
        <FilterOptions
          question="Type"
          none="No types here yet."
          // Chips read best short: "OPC".
          options={subs.map((sub) => ({
            ...sub,
            id: sub.slug,
            name: category === 'cement' ? bagName(sub.name) : sub.name,
          }))}
          chosen={draft.types}
          onToggle={(slug) => {
            const sub = subs.find((each) => each.slug === slug);
            if (sub) toggle(sub, slug);
          }}
        />
      </Section>
      {opened.map((sub) => (
        <Section key={sub.slug} title={sub.name}>
          <FilterOptions
            question={sub.name}
            none="No types here yet."
            options={(sub.subcategories ?? []).map((type) => ({ ...type, id: type.slug }))}
            chosen={draft.types}
            onToggle={(slug) => toggle(sub, slug)}
          />
        </Section>
      ))}
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const c = useColors();
  return (
    <View style={styles.section}>
      <Text style={[textStyles.rowTitle, { color: c.ink }]} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: 20 },
  section: { gap: 10 },
  // Side by side as drawn; one under the other where large text needs the width.
  prices: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  price: { flexGrow: 1, flexBasis: 130 },
  card: { paddingHorizontal: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  footer: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  show: { flexGrow: 1, flexBasis: 180 },
});
