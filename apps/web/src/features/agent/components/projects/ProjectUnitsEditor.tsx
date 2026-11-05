import { useState } from 'react';
import type { ProjectConfiguration } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { parseRupeesToPaise } from '@buybuild/utils/formatters';

const TYPES: { value: ProjectConfiguration['propertyType']; label: string }[] = [
  { value: 'apartment', label: 'Apartment' },
  { value: 'villa', label: 'Villa' },
  { value: 'plot', label: 'Plot' },
  { value: 'commercial_office', label: 'Office' },
  { value: 'commercial_shop', label: 'Shop' },
];

interface Row {
  propertyType: ProjectConfiguration['propertyType'];
  bedrooms: string;
  carpet: string;
  builtUp: string;
  from: string;
  to: string;
}

const toRow = (unit: ProjectConfiguration): Row => ({
  propertyType: unit.propertyType,
  bedrooms: unit.bedrooms == null ? '' : String(unit.bedrooms),
  carpet: unit.carpetAreaSqft ? String(unit.carpetAreaSqft) : '',
  builtUp: unit.builtUpAreaSqft ? String(unit.builtUpAreaSqft) : '',
  from: unit.pricePaiseFrom ? String(unit.pricePaiseFrom / 100) : '',
  to: unit.pricePaiseTo ? String(unit.pricePaiseTo / 100) : '',
});

const EMPTY: Row = { propertyType: 'apartment', bedrooms: '2', carpet: '', builtUp: '', from: '', to: '' };
const cell = 'w-full min-h-11 rounded-lg border border-slate-400 px-2 text-sm';

/**
 * The unit mix: one row per type, with a "from" price. Saved whole, so a
 * half-edited mix never shows on the live page. Prices are typed in rupees
 * and sent as paise.
 */
export function ProjectUnitsEditor({
  units,
  isLocked,
  onSave,
}: {
  units: ProjectConfiguration[];
  isLocked: boolean;
  onSave: (units: ProjectConfiguration[]) => Promise<void>;
}) {
  const [rows, setRows] = useState<Row[]>(units.length ? units.map(toRow) : [EMPTY]);
  const [note, setNote] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const update = (index: number, key: keyof Row, value: string) =>
    setRows((current) => current.map((row, at) => (at === index ? { ...row, [key]: value } : row)));

  const save = async () => {
    setNote('');
    const units: ProjectConfiguration[] = [];
    for (const [index, row] of rows.entries()) {
      const from = row.from.trim() === '' ? null : parseRupeesToPaise(row.from);
      const to = row.to.trim() === '' ? null : parseRupeesToPaise(row.to);
      if ((row.from.trim() !== '' && from === null) || (row.to.trim() !== '' && to === null)) {
        setNote(`Row ${index + 1}: enter prices in rupees, like 45,00,000.`);
        return;
      }
      units.push({
        propertyType: row.propertyType,
        bedrooms: row.bedrooms === '' ? null : Number(row.bedrooms),
        carpetAreaSqft: row.carpet === '' ? null : Number(row.carpet),
        builtUpAreaSqft: row.builtUp === '' ? null : Number(row.builtUp),
        pricePaiseFrom: from,
        pricePaiseTo: to,
      });
    }
    setIsSaving(true);
    try {
      await onSave(units);
      setNote('Unit types saved.');
    } catch (cause) {
      setNote(cause instanceof Error ? cause.message : 'Could not save.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="p-5 rounded-2xl bg-white border border-slate-200 space-y-4" aria-labelledby="units-title">
      <div>
        <h2 id="units-title" className="font-heading font-black text-lg text-slate-900">
          Unit types and prices
        </h2>
        <p className="text-xs text-slate-600">Bedrooms: 0 for a studio or 1 RK; leave empty for plots and offices.</p>
      </div>
      <fieldset disabled={isLocked || isSaving} className="space-y-3">
        <legend className="sr-only">Unit types</legend>
        {rows.map((row, index) => (
          <div key={index} className="grid gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-7 sm:items-end">
            <label className="text-xs font-bold text-slate-700">
              Type
              <select className={cell} value={row.propertyType} onChange={(e) => update(index, 'propertyType', e.target.value)}>
                {TYPES.map((type) => (
                  <option key={type.value} value={type.value}>
                    {type.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-bold text-slate-700">
              Bedrooms
              <input className={cell} inputMode="numeric" value={row.bedrooms} onChange={(e) => update(index, 'bedrooms', e.target.value.replace(/\D/g, '').slice(0, 2))} />
            </label>
            <label className="text-xs font-bold text-slate-700">
              Carpet sq.ft
              <input className={cell} inputMode="numeric" value={row.carpet} onChange={(e) => update(index, 'carpet', e.target.value.replace(/\D/g, ''))} />
            </label>
            <label className="text-xs font-bold text-slate-700">
              Built-up sq.ft
              <input className={cell} inputMode="numeric" value={row.builtUp} onChange={(e) => update(index, 'builtUp', e.target.value.replace(/\D/g, ''))} />
            </label>
            <label className="text-xs font-bold text-slate-700">
              Price from (₹)
              <input className={cell} inputMode="numeric" value={row.from} onChange={(e) => update(index, 'from', e.target.value)} />
            </label>
            <label className="text-xs font-bold text-slate-700">
              Price to (₹)
              <input className={cell} inputMode="numeric" value={row.to} onChange={(e) => update(index, 'to', e.target.value)} />
            </label>
            <Button
              variant="ghost"
              size="sm"
              className="min-h-11 text-xs"
              onClick={() => setRows((current) => current.filter((_, at) => at !== index))}
              aria-label={`Remove unit type ${index + 1}`}
            >
              Remove
            </Button>
          </div>
        ))}
      </fieldset>
      {isLocked ? null : (
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" size="sm" className="text-xs" onClick={() => setRows((current) => [...current, EMPTY])} disabled={rows.length >= 30}>
            Add a unit type
          </Button>
          <Button size="sm" className="text-xs font-black" onClick={() => void save()} disabled={isSaving}>
            {isSaving ? 'Saving…' : 'Save unit types'}
          </Button>
          {note ? (
            <p role="status" className="text-xs font-bold text-slate-700">
              {note}
            </p>
          ) : null}
        </div>
      )}
    </section>
  );
}
