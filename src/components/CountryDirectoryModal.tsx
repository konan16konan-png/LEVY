import { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import { ContinentFr, CountryFeatureRecord } from '../types';

interface CountryDirectoryModalProps {
  isOpen: boolean;
  countries: CountryFeatureRecord[];
  selectedId: string | null;
  onClose: () => void;
  onSelectCountry: (country: CountryFeatureRecord) => void;
}

const CONTINENTS: (ContinentFr | 'Tous')[] = [
  'Tous',
  'Afrique',
  'Europe',
  'Asie',
  'Amérique du Nord',
  'Amérique du Sud',
  'Océanie',
  'Antarctique',
];

export function CountryDirectoryModal({
  isOpen,
  countries,
  selectedId,
  onClose,
  onSelectCountry,
}: CountryDirectoryModalProps) {
  const [continent, setContinent] = useState<ContinentFr | 'Tous'>('Tous');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const q = query.trim().toLowerCase();
  const filtered = countries.filter((c) => {
    const matchContinent = continent === 'Tous' || c.meta.continent === continent;
    const matchQuery =
      !q ||
      c.meta.nameFr.toLowerCase().includes(q) ||
      c.meta.capital.toLowerCase().includes(q) ||
      c.meta.continent.toLowerCase().includes(q);
    return matchContinent && matchQuery;
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="directory-title"
    >
      <div
        className="w-full max-w-4xl h-[82vh] bg-slate-900 border border-slate-700/80 rounded-xl flex flex-col overflow-hidden text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 id="directory-title" className="font-display text-xl font-semibold text-white">
              Annuaire mondial des pays et territoires
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
              {filtered.length} sur {countries.length} territoires · Cliquez sur un pays pour orienter le globe
            </p>
          </div>

          <button
            onClick={onClose}
            aria-label="Fermer l’annuaire"
            className="p-2 rounded-lg border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Filters */}
        <div className="px-6 py-4 border-b border-slate-800 flex flex-col gap-3 shrink-0 bg-slate-950/40">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher un pays, une capitale ou un continent..."
              aria-label="Rechercher dans l’annuaire mondial"
              className="w-full pl-10 pr-3.5 py-2 text-sm rounded-lg border border-slate-700 bg-slate-900 text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {CONTINENTS.map((item) => {
              const active = continent === item;
              return (
                <button
                  key={item}
                  onClick={() => setContinent(item)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-sky-600 text-white'
                      : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  {item}
                </button>
              );
            })}
          </div>
        </div>

        {/* Country Table */}
        <div className="flex-1 overflow-y-auto px-6 py-2">
          {filtered.length === 0 ? (
            <div className="py-16 text-center">
              <p className="text-sm font-medium text-slate-200">
                Aucun pays trouvé pour cette recherche.
              </p>
              <button
                onClick={() => {
                  setContinent('Tous');
                  setQuery('');
                }}
                className="mt-4 px-4 py-2 text-xs font-medium rounded-lg border border-slate-700 text-slate-200 hover:bg-slate-800 cursor-pointer"
              >
                Réinitialiser les filtres
              </button>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-slate-900 border-b border-slate-800 text-xs font-medium text-slate-400">
                <tr>
                  <th className="py-2.5 pr-3">Pays / Territoire</th>
                  <th className="py-2.5 px-3">Capitale</th>
                  <th className="py-2.5 px-3 hidden sm:table-cell">Continent</th>
                  <th className="py-2.5 px-3 text-right hidden md:table-cell">Population</th>
                  <th className="py-2.5 pl-3 text-right hidden lg:table-cell">Superficie</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-sm">
                {filtered.map((country) => {
                  const isSelected = country.id === selectedId;
                  return (
                    <tr
                      key={country.id}
                      onClick={() => {
                        onSelectCountry(country);
                        onClose();
                      }}
                      className={`h-10 cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-sky-950/60 text-sky-200'
                          : 'hover:bg-slate-800/60 text-slate-200'
                      }`}
                    >
                      <td className="py-2 pr-3 font-medium whitespace-nowrap">
                        {country.meta.nameFr}
                      </td>
                      <td className="py-2 px-3 text-slate-300 whitespace-nowrap">
                        {country.meta.capital}
                      </td>
                      <td className="py-2 px-3 text-xs text-slate-400 hidden sm:table-cell whitespace-nowrap">
                        {country.meta.continent}
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-xs text-slate-300 tabular-nums hidden md:table-cell whitespace-nowrap">
                        {country.meta.population}
                      </td>
                      <td className="py-2 pl-3 text-right font-mono text-xs text-slate-400 tabular-nums hidden lg:table-cell whitespace-nowrap">
                        {country.meta.areaKm2 > 0
                          ? `${country.meta.areaKm2.toLocaleString('fr-FR')} km²`
                          : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
