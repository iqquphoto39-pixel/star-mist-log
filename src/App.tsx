import { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye } from 'lucide-react';
import type { Spot, SpotWeatherBundle } from './types/astro';
import {
  loadGearProfile,
  loadSpotsFromStorage,
  saveGearProfile,
  saveSpotsToStorage,
  STORAGE_KEYS,
} from './data/presets';
import { fetchSpotWeatherBundle } from './lib/openMeteo';
import { buildSevenNightForecasts } from './lib/scoring';
import { ForecastTab } from './components/ForecastTab';
import { AnnualCalendarTab } from './components/AnnualCalendarTab';
import { SpotManagerTab } from './components/SpotManagerTab';

type ActiveTab = 'forecast' | 'calendar' | 'spots';

export default function App() {
  const [spots, setSpots] = useState<Spot[]>(() => loadSpotsFromStorage());
  const [selectedSpotId, setSelectedSpotId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SELECTED_SPOT);
      const initialSpots = loadSpotsFromStorage();
      if (saved && initialSpots.some((s) => s.id === saved)) return saved;
      return initialSpots[0]?.id ?? '';
    } catch {
      return loadSpotsFromStorage()[0]?.id ?? '';
    }
  });
  const [activeTab, setActiveTab] = useState<ActiveTab>('forecast');
  const [redVision, setRedVision] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.RED_VISION) === 'true';
    } catch {
      return false;
    }
  });
  const [gearProfile, setGearProfile] = useState<string>(() => loadGearProfile());

  // Weather cache keyed by spotId
  const [weatherCache, setWeatherCache] = useState<Record<string, SpotWeatherBundle>>({});
  const [loadingSpotId, setLoadingSpotId] = useState<string | null>(null);
  const [weatherError, setWeatherError] = useState<string | null>(null);

  const selectedSpot = useMemo(
    () => spots.find((s) => s.id === selectedSpotId) ?? spots[0],
    [spots, selectedSpotId]
  );

  // Sync red-vision theme attribute and iOS status bar theme-color meta
  useEffect(() => {
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (redVision) {
      document.documentElement.setAttribute('data-theme', 'red-vision');
      themeMeta?.setAttribute('content', '#070101');
    } else {
      document.documentElement.removeAttribute('data-theme');
      themeMeta?.setAttribute('content', '#07090E');
    }
    try {
      localStorage.setItem(STORAGE_KEYS.RED_VISION, String(redVision));
    } catch {
      // Ignore storage error
    }
  }, [redVision]);

  useEffect(() => {
    if (selectedSpot?.id) {
      try {
        localStorage.setItem(STORAGE_KEYS.SELECTED_SPOT, selectedSpot.id);
      } catch {
        // Ignore storage error
      }
    }
  }, [selectedSpot?.id]);

  const loadWeatherForSpot = useCallback(async (spot: Spot, force = false) => {
    if (!force && weatherCache[spot.id]) {
      setWeatherError(null);
      return;
    }
    setLoadingSpotId(spot.id);
    setWeatherError(null);
    try {
      const bundle = await fetchSpotWeatherBundle(spot);
      setWeatherCache((prev) => ({ ...prev, [spot.id]: bundle }));
    } catch (err) {
      setWeatherError(
        err instanceof Error ? err.message : 'Open-Meteo 気象データの取得に失敗しました。'
      );
    } finally {
      setLoadingSpotId((curr) => (curr === spot.id ? null : curr));
    }
  }, [weatherCache]);

  // Fetch real Open-Meteo data when selected spot changes
  useEffect(() => {
    if (selectedSpot) {
      loadWeatherForSpot(selectedSpot, false);
    }
  }, [selectedSpot?.id, selectedSpot?.lat, selectedSpot?.lon, selectedSpot?.basinLat, selectedSpot?.basinLon]);

  const activeBundle = selectedSpot ? weatherCache[selectedSpot.id] ?? null : null;

  const activeNights = useMemo(() => {
    if (!selectedSpot || !activeBundle) return [];
    return buildSevenNightForecasts(selectedSpot, activeBundle);
  }, [selectedSpot, activeBundle]);

  const handleSaveSpots = (nextSpots: Spot[]) => {
    setSpots(nextSpots);
    saveSpotsToStorage(nextSpots);
    if (!nextSpots.some((s) => s.id === selectedSpotId) && nextSpots[0]) {
      setSelectedSpotId(nextSpots[0].id);
    }
    // Clear cache entries for edited/removed spots so updated coordinates refetch fresh data
    setWeatherCache({});
  };

  const handleGearProfileChange = (val: string) => {
    setGearProfile(val);
    saveGearProfile(val);
  };

  const handleCacheBundle = (bundle: SpotWeatherBundle) => {
    setWeatherCache((prev) => ({ ...prev, [bundle.spotId]: bundle }));
  };

  const localSpots = useMemo(() => spots.filter((s) => s.category === 'local'), [spots]);
  const benchmarkSpots = useMemo(() => spots.filter((s) => s.category === 'benchmark'), [spots]);

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      {/* Strict 3-Zone Top Bar with iPhone Notch / Dynamic Island safe-area-inset-top protection */}
      <header
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
        className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/95 backdrop-blur-sm"
      >
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Brand wordmark */}
          <h1 className="text-base sm:text-lg font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap shrink-0">
            星霧観測ログ
          </h1>

          {/* Zone 2: Primary navigation tabs (Desktop) */}
          <nav
            aria-label="メインナビゲーション"
            className="hidden md:flex items-center gap-7 h-full"
          >
            {(
              [
                { id: 'forecast', label: '7日間予報' },
                { id: 'calendar', label: '年間カレンダー' },
                { id: 'spots', label: 'スポット＆比較' },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`h-full inline-flex items-center text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-[var(--accent-primary)] text-[var(--text-primary)]'
                      : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action — Red-Light Night Vision Switch */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setRedVision((prev) => !prev)}
              aria-pressed={redVision}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                redVision
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                  : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{redVision ? '赤色光 ON' : '赤色光モード'}</span>
            </button>
          </div>
        </div>

        {/* Mobile Tab Strip (compact, within 15% sticky budget) */}
        <nav
          aria-label="モバイルナビゲーション"
          className="md:hidden grid grid-cols-3 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]"
        >
          {(
            [
              { id: 'forecast', label: '7日間予報' },
              { id: 'calendar', label: '年間カレンダー' },
              { id: 'spots', label: 'スポット＆比較' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'border-[var(--accent-primary)] text-[var(--accent-primary)]'
                    : 'border-transparent text-[var(--text-secondary)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-[1400px] w-full mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* Categorized Spot Selector Bar */}
        <section
          aria-label="観測スポット切替"
          className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] rounded-md p-3.5 space-y-2.5"
        >
          <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
            <span className="text-[11px] font-semibold text-[var(--accent-primary)] whitespace-nowrap shrink-0 lg:w-44">
              星空・天の川スポット
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {localSpots.map((s) => {
                const active = selectedSpot?.id === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSelectedSpotId(s.id)}
                    className={`px-2.5 py-1.5 text-xs rounded border transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--text-primary)] font-semibold'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    {s.name}
                  </button>
                );
              })}
            </div>
          </div>

          {benchmarkSpots.length > 0 && (
            <div className="flex flex-col lg:flex-row lg:items-center gap-2.5 pt-2.5 border-t border-[var(--border-hairline)]">
              <span className="text-[11px] font-semibold text-[var(--accent-amber)] whitespace-nowrap shrink-0 lg:w-44">
                全国ベンチマーク
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {benchmarkSpots.map((s) => {
                  const active = selectedSpot?.id === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSelectedSpotId(s.id)}
                      className={`px-2.5 py-1.5 text-xs rounded border transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'border-[var(--accent-amber)] bg-[var(--accent-amber-soft)] text-[var(--text-primary)] font-semibold'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      {s.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Active Tab View */}
        {selectedSpot && activeTab === 'forecast' && (
          <ForecastTab
            spot={selectedSpot}
            bundle={activeBundle}
            nights={activeNights}
            loading={loadingSpotId === selectedSpot.id}
            error={weatherError}
            gearProfile={gearProfile}
            onGearProfileChange={handleGearProfileChange}
            onRefresh={() => loadWeatherForSpot(selectedSpot, true)}
          />
        )}

        {selectedSpot && activeTab === 'calendar' && (
          <AnnualCalendarTab
            spot={selectedSpot}
            elevation={activeBundle?.elevation ?? null}
          />
        )}

        {activeTab === 'spots' && (
          <SpotManagerTab
            spots={spots}
            selectedSpotId={selectedSpot?.id ?? ''}
            weatherCache={weatherCache}
            gearProfile={gearProfile}
            onSelectSpotAndViewForecast={(spotId) => {
              setSelectedSpotId(spotId);
              setActiveTab('forecast');
            }}
            onSaveSpots={handleSaveSpots}
            onCacheBundle={handleCacheBundle}
          />
        )}
      </main>

      <footer
        style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom, 0px))' }}
        className="border-t border-[var(--border-hairline)] pt-4 mt-6"
      >
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
          <span>
            星霧観測ログ ·{' '}
            <a
              href="https://open-meteo.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-[var(--text-primary)]"
            >
              Weather data by Open-Meteo.com
            </a>{' '}
            (CC BY 4.0) · 天文計算: astronomy-engine
          </span>
          <span className="font-mono-num">JST (Asia/Tokyo) · 非商用OSS · 設定・APIキーはブラウザのみに保存</span>
        </div>
      </footer>
    </div>
  );
}
