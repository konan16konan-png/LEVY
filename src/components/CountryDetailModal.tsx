import { useEffect } from 'react';
import { ChevronLeft, ChevronRight, Compass, X } from 'lucide-react';
import { CountryFeatureRecord } from '../types';

interface CountryDetailModalProps {
  country: CountryFeatureRecord | null;
  onClose: () => void;
  onStepCountry: (direction: -1 | 1) => void;
}

function formatCoordinates(lat: number, lon: number): string {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lonDir = lon >= 0 ? 'E' : 'O';
  return `${Math.abs(lat).toFixed(2)}° ${latDir} · ${Math.abs(lon).toFixed(2)}° ${lonDir}`;
}

export function CountryDetailModal({
  country,
  onClose,
  onStepCountry,
}: CountryDetailModalProps) {
  useEffect(() => {
    if (!country) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [country, onClose]);

  if (!country) return null;

  const { meta, centroid } = country;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="country-modal-title"
    >
      <div
        className="w-full max-w-xl bg-slate-900 border border-slate-700/80 rounded-xl p-6 sm:p-8 text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs text-sky-400 font-medium tabular-nums">
              {meta.continent} · {formatCoordinates(centroid.lat, centroid.lon)}
            </p>
            <h2
              id="country-modal-title"
              className="font-display text-2xl sm:text-3xl font-bold text-white mt-1"
            >
              {meta.nameFr}
            </h2>
          </div>

          <button
            onClick={onClose}
            aria-label="Fermer la fiche pays"
            className="p-2 rounded-lg border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-5 my-6 py-6 border-y border-slate-800 text-sm">
          <div>
            <dt className="text-xs text-slate-400">Capitale</dt>
            <dd className="text-white font-medium mt-1">{meta.capital}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-400">Continent</dt>
            <dd className="text-white font-medium mt-1">{meta.continent}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-400">Population estimée</dt>
            <dd className="font-mono text-white font-medium mt-1 tabular-nums">
              {meta.population}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-400">Superficie</dt>
            <dd className="font-mono text-white font-medium mt-1 tabular-nums">
              {meta.areaKm2 > 0 ? `${meta.areaKm2.toLocaleString('fr-FR')} km²` : '—'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-400">Langue(s) principale(s)</dt>
            <dd className="text-white font-medium mt-1">{meta.language}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-400">Devise</dt>
            <dd className="text-white font-medium mt-1">{meta.currency}</dd>
          </div>
        </dl>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              onClick={() => onStepCountry(-1)}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Précédent</span>
            </button>
            <button
              onClick={() => onStepCountry(1)}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>Suivant</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-sky-600 hover:bg-sky-500 text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            <Compass className="w-3.5 h-3.5" />
            <span>Revenir au globe</span>
          </button>
        </div>
      </div>
    </div>
  );
}
