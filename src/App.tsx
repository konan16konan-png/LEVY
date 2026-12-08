import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Globe2,
  Grid,
  Info,
  List,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Shuffle,
  X,
} from 'lucide-react';
import { CountryDetailModal } from './components/CountryDetailModal';
import { CountryDirectoryModal } from './components/CountryDirectoryModal';
import { EarthGlobe } from './components/EarthGlobe';
import { CountryFeatureRecord, GlobeThemeMode } from './types';
import { WORLD_COUNTRIES } from './utils/globeGeometry';

export default function App() {
  const [theme, setTheme] = useState<GlobeThemeMode>('politique');
  const [autoRotate, setAutoRotate] = useState(true);
  const [showGraticule, setShowGraticule] = useState(true);
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const [selectedCountry, setSelectedCountry] = useState<CountryFeatureRecord | null>(() => {
    return WORLD_COUNTRIES.find((c) => c.id === '384') ?? WORLD_COUNTRIES[0] ?? null;
  });
  const [detailModalCountry, setDetailModalCountry] = useState<CountryFeatureRecord | null>(null);
  const [directoryOpen, setDirectoryOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [zoomCommand, setZoomCommand] = useState<{
    type: 'in' | 'out' | 'reset';
    seq: number;
  } | null>(null);

  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return WORLD_COUNTRIES.filter(
      (c) =>
        c.meta.nameFr.toLowerCase().includes(q) ||
        c.meta.capital.toLowerCase().includes(q) ||
        c.meta.continent.toLowerCase().includes(q)
    ).slice(0, 8);
  }, [searchQuery]);

  // Close search dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Keyboard shortcut 'H' to collapse/expand bottom dock
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleSelectCountry = (country: CountryFeatureRecord) => {
    setSelectedCountry(country);
    setAutoRotate(false);
    setSearchOpen(false);
    setSearchQuery('');
  };

  const handleRandomCountry = () => {
    if (WORLD_COUNTRIES.length === 0) return;
    const pool = WORLD_COUNTRIES.filter((c) => c.id !== selectedCountry?.id);
    const pick = pool[Math.floor(Math.random() * pool.length)] ?? WORLD_COUNTRIES[0];
    handleSelectCountry(pick);
  };

  const handleStepCountry = (direction: -1 | 1) => {
    const active = detailModalCountry ?? selectedCountry;
    if (!active) return;
    const idx = WORLD_COUNTRIES.findIndex((c) => c.id === active.id);
    const nextIdx = (idx + direction + WORLD_COUNTRIES.length) % WORLD_COUNTRIES.length;
    const nextCountry = WORLD_COUNTRIES[nextIdx];
    setSelectedCountry(nextCountry);
    setAutoRotate(false);
    if (detailModalCountry) {
      setDetailModalCountry(nextCountry);
    }
  };

  const triggerZoom = (type: 'in' | 'out' | 'reset') => {
    setZoomCommand((prev) => ({ type, seq: (prev?.seq ?? 0) + 1 }));
  };

  const isLightGlobe = theme === 'carto';

  return (
    <div className="relative w-screen h-screen overflow-hidden select-none bg-slate-950">
      {/* Isolated Full-Viewport 3D WebGL Globe */}
      <EarthGlobe
        theme={theme}
        autoRotate={autoRotate}
        showGraticule={showGraticule}
        selectedCountry={selectedCountry}
        zoomCommand={zoomCommand}
        onSelectCountry={handleSelectCountry}
      />

      {/* Minimal Top Bar Overlay (no backdrop-blur over WebGL) */}
      <header className="fixed top-4 left-4 right-4 z-20 pointer-events-none flex flex-wrap items-center justify-between gap-3">
        <div
          className={`pointer-events-auto flex items-center gap-3 px-4 py-2 rounded-xl border shadow-lg ${
            isLightGlobe
              ? 'bg-white/95 border-slate-300 text-slate-900'
              : 'bg-slate-950/90 border-slate-800 text-slate-100'
          }`}
        >
          <Globe2 className="w-4 h-4 text-sky-500 shrink-0" />
          <span className="font-display text-base font-bold tracking-tight whitespace-nowrap shrink-0">
            Terra
          </span>
          <span className="hidden sm:inline text-xs text-slate-400 tabular-nums whitespace-nowrap">
            {WORLD_COUNTRIES.length} pays et territoires
          </span>
        </div>

        {/* Search + Directory + Random Actions */}
        <div className="pointer-events-auto flex items-center gap-2 flex-1 sm:flex-initial justify-end max-w-full">
          <div ref={searchBoxRef} className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              placeholder="Chercher un pays ou une capitale..."
              aria-label="Rechercher un pays sur le globe"
              className={`w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border shadow-lg focus:outline-none focus:ring-2 focus:ring-sky-500/50 ${
                isLightGlobe
                  ? 'bg-white/95 border-slate-300 text-slate-900 placeholder:text-slate-400'
                  : 'bg-slate-950/90 border-slate-800 text-slate-100 placeholder:text-slate-500'
              }`}
            />

            {searchOpen && searchQuery.trim().length > 0 && (
              <div
                className={`absolute left-0 right-0 mt-2 rounded-xl border shadow-2xl overflow-hidden z-30 ${
                  isLightGlobe
                    ? 'bg-white border-slate-200 text-slate-900'
                    : 'bg-slate-900 border-slate-700 text-slate-100'
                }`}
              >
                {searchResults.length === 0 ? (
                  <p className="px-4 py-3 text-xs text-slate-400">
                    Aucun pays trouvé pour « {searchQuery} ».
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-800/30 max-h-72 overflow-y-auto">
                    {searchResults.map((country) => (
                      <li key={country.id}>
                        <button
                          onClick={() => handleSelectCountry(country)}
                          className={`w-full px-4 py-2.5 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                            isLightGlobe ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
                          }`}
                        >
                          <span className="text-sm font-medium truncate">
                            {country.meta.nameFr}
                          </span>
                          <span className="text-xs text-slate-400 shrink-0">
                            {country.meta.capital}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          <button
            onClick={() => setDirectoryOpen(true)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl border shadow-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isLightGlobe
                ? 'bg-white/95 border-slate-300 text-slate-900 hover:bg-slate-100'
                : 'bg-slate-950/90 border-slate-800 text-slate-100 hover:bg-slate-900'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Annuaire</span>
          </button>

          <button
            onClick={handleRandomCountry}
            title="Découvrir un pays au hasard"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl bg-sky-600 hover:bg-sky-500 text-white shadow-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Aléatoire</span>
          </button>
        </div>
      </header>

      {/* Collapsible Bottom Control Dock (Zero Viewport Center Occlusion) */}
      <div
        className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(920px,94vw)] transition-transform duration-200 ${
          dockCollapsed ? 'translate-y-[calc(100%-36px)]' : 'translate-y-0'
        }`}
      >
        {/* Collapse Toggle Handle */}
        <div className="flex justify-center mb-1.5">
          <button
            onClick={() => setDockCollapsed((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-medium rounded-lg border shadow-md transition-colors whitespace-nowrap cursor-pointer ${
              isLightGlobe
                ? 'bg-white/95 border-slate-300 text-slate-700 hover:bg-slate-100'
                : 'bg-slate-950/90 border-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Afficher les contrôles</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>Masquer les contrôles</span>
              </>
            )}
          </button>
        </div>

        {/* Main Dock Panel */}
        <div
          className={`rounded-xl border shadow-2xl overflow-hidden ${
            isLightGlobe
              ? 'bg-white/95 border-slate-300 text-slate-900'
              : 'bg-slate-950/90 border-slate-800 text-slate-100'
          }`}
        >
          {/* Selected Country Strip */}
          {selectedCountry && (
            <div
              className={`px-4 py-3 border-b flex flex-wrap items-center justify-between gap-3 ${
                isLightGlobe ? 'border-slate-200 bg-slate-50/80' : 'border-slate-800 bg-slate-900/60'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                  <h2 className="font-display text-base sm:text-lg font-semibold truncate">
                    {selectedCountry.meta.nameFr}
                  </h2>
                  <span className="text-xs text-slate-400 tabular-nums">
                    {selectedCountry.meta.continent} · Capitale : {selectedCountry.meta.capital} · {selectedCountry.meta.population} hab. · {selectedCountry.meta.areaKm2 > 0 ? `${selectedCountry.meta.areaKm2.toLocaleString('fr-FR')} km²` : '—'}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => setDetailModalCountry(selectedCountry)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-sky-600 hover:bg-sky-500 text-white transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Info className="w-3.5 h-3.5" />
                  <span>Fiche complète</span>
                </button>
                <button
                  onClick={() => setSelectedCountry(null)}
                  aria-label="Désélectionner le pays"
                  className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                    isLightGlobe
                      ? 'border-slate-300 text-slate-500 hover:text-slate-900'
                      : 'border-slate-700 text-slate-400 hover:text-white'
                  }`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Controls Row */}
          <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
            {/* Globe Visual Theme Switcher */}
            <div
              role="tablist"
              aria-label="Style du globe"
              className={`inline-flex items-center gap-1 p-1 rounded-lg ${
                isLightGlobe ? 'bg-slate-100' : 'bg-slate-900'
              }`}
            >
              {(
                [
                  { id: 'politique', label: 'Politique' },
                  { id: 'nocturne', label: 'Nocturne' },
                  { id: 'carto', label: 'Carto clair' },
                ] as const
              ).map((item) => {
                const active = theme === item.id;
                return (
                  <button
                    key={item.id}
                    role="tab"
                    aria-selected={active}
                    onClick={() => setTheme(item.id)}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? isLightGlobe
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'bg-slate-800 text-white shadow-xs'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {/* Globe Motion & Camera Controls */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                onClick={() => setAutoRotate((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  autoRotate
                    ? 'border-sky-500/60 bg-sky-600/15 text-sky-400'
                    : isLightGlobe
                    ? 'border-slate-300 text-slate-700 hover:bg-slate-100'
                    : 'border-slate-800 text-slate-300 hover:bg-slate-900'
                }`}
              >
                {autoRotate ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>Rotation</span>
              </button>

              <button
                onClick={() => setShowGraticule((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  showGraticule
                    ? 'border-sky-500/60 bg-sky-600/15 text-sky-400'
                    : isLightGlobe
                    ? 'border-slate-300 text-slate-700 hover:bg-slate-100'
                    : 'border-slate-800 text-slate-300 hover:bg-slate-900'
                }`}
              >
                <Grid className="w-3.5 h-3.5" />
                <span>Méridiens</span>
              </button>

              <div className="inline-flex items-center gap-1 ml-1">
                <button
                  onClick={() => triggerZoom('out')}
                  aria-label="Dézoomer"
                  title="Dézoomer"
                  className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                    isLightGlobe
                      ? 'border-slate-300 text-slate-700 hover:bg-slate-100'
                      : 'border-slate-800 text-slate-300 hover:bg-slate-900'
                  }`}
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => triggerZoom('in')}
                  aria-label="Zoomer"
                  title="Zoomer"
                  className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                    isLightGlobe
                      ? 'border-slate-300 text-slate-700 hover:bg-slate-100'
                      : 'border-slate-800 text-slate-300 hover:bg-slate-900'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => {
                    triggerZoom('reset');
                    setAutoRotate(true);
                  }}
                  title="Réinitialiser la vue globale"
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isLightGlobe
                      ? 'border-slate-300 text-slate-700 hover:bg-slate-100'
                      : 'border-slate-800 text-slate-300 hover:bg-slate-900'
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Vue globale</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Country Full Fact Sheet Modal */}
      <CountryDetailModal
        country={detailModalCountry}
        onClose={() => setDetailModalCountry(null)}
        onStepCountry={handleStepCountry}
      />

      {/* Full World Country Directory Modal */}
      <CountryDirectoryModal
        isOpen={directoryOpen}
        countries={WORLD_COUNTRIES}
        selectedId={selectedCountry?.id ?? null}
        onClose={() => setDirectoryOpen(false)}
        onSelectCountry={handleSelectCountry}
      />
    </div>
  );
}
