import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  CloudFog,
  Copy,
  Droplets,
  ExternalLink,
  KeyRound,
  Moon,
  RefreshCw,
  Sparkles,
  Wind,
} from 'lucide-react';
import type { DewLevel, NightForecastSummary, Spot, SpotWeatherBundle } from '../types/astro';
import {
  getActiveModelForProvider,
  getProviderLabel,
  getSavedAiProvider,
  hasAiCredential,
  loadCachedBriefing,
  PinRequiredError,
  requestShootingBriefing,
  saveCachedBriefing,
  type AiProvider,
} from '../lib/geminiClient';
import { MarkdownRenderer } from './MarkdownRenderer';
import { NightTimelineChart } from './NightTimelineChart';
import { PinPromptModal, type AiAuthVerifiedResult } from './PinPromptModal';
import {
  ColdBatteryIllustrationSvg,
  LensHeaterIllustrationSvg,
  MiniCloudLayersSvg,
  MiniRingGauge,
  RealMoonPhaseSvg,
  SkyEmakiBar,
  WindTripodIllustrationSvg,
} from './AstroVisuals';
import { MountainCrossSectionSvg } from './MountainCrossSectionSvg';
import { SkyCompassSvg } from './SkyCompassSvg';

interface ForecastTabProps {
  spot: Spot;
  bundle: SpotWeatherBundle | null;
  nights: NightForecastSummary[];
  loading: boolean;
  error: string | null;
  gearProfile: string;
  onGearProfileChange: (val: string) => void;
  onRefresh: () => void;
}

function dewBadgeText(level: DewLevel): string {
  if (level === 'danger') return '結露危険';
  if (level === 'caution') return '結露警戒';
  return '結露低';
}

function scoreColorClass(score: number): string {
  if (score >= 75) return 'text-[var(--accent-primary)]';
  if (score >= 50) return 'text-[var(--accent-amber)]';
  return 'text-[var(--text-secondary)]';
}

function dewColorClass(level: DewLevel): string {
  if (level === 'danger') return 'text-[var(--accent-rose)]';
  if (level === 'caution') return 'text-[var(--accent-amber)]';
  return 'text-[var(--text-secondary)]';
}

function formatSavedTime(iso: string): string {
  try {
    const d = new Date(iso);
    const jst = new Date(d.getTime() + 9 * 3600 * 1000);
    const mm = jst.getUTCMonth() + 1;
    const dd = jst.getUTCDate();
    const hh = String(jst.getUTCHours()).padStart(2, '0');
    const mi = String(jst.getUTCMinutes()).padStart(2, '0');
    return `${mm}/${dd} ${hh}:${mi} 保存`;
  } catch {
    return 'ローカル保存済';
  }
}

export const ForecastTab: React.FC<ForecastTabProps> = ({
  spot,
  bundle,
  nights,
  loading,
  error,
  gearProfile,
  onGearProfileChange,
  onRefresh,
}) => {
  const [selectedNightIdx, setSelectedNightIdx] = useState(0);
  const [selectedHourIdx, setSelectedHourIdx] = useState(4); // defaults near 22:00 / star peak
  const [expandedMobileRow, setExpandedMobileRow] = useState<number | null>(null);
  const [editingGear, setEditingGear] = useState(false);
  const [gearDraft, setGearDraft] = useState(gearProfile);

  // AI on-demand briefing state (backed by localStorage cache per spotId + date)
  const [briefingText, setBriefingText] = useState<string | null>(null);
  const [briefingSavedAt, setBriefingSavedAt] = useState<string | null>(null);
  const [briefingProvider, setBriefingProvider] = useState<AiProvider | null>(null);
  const [briefingModel, setBriefingModel] = useState<string | null>(null);
  const [briefingLoading, setBriefingLoading] = useState(false);
  const [briefingError, setBriefingError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [activeProvider, setActiveProvider] = useState<AiProvider>(() => getSavedAiProvider());
  const [activeModel, setActiveModel] = useState<string>(() => getActiveModelForProvider());

  const refreshAiConfig = () => {
    const provider = getSavedAiProvider();
    setActiveProvider(provider);
    setActiveModel(getActiveModelForProvider(provider));
  };

  useEffect(() => {
    setSelectedNightIdx(0);
    setExpandedMobileRow(null);
  }, [spot.id]);

  useEffect(() => {
    setGearDraft(gearProfile);
  }, [gearProfile]);

  const selectedNight = nights[selectedNightIdx] ?? nights[0] ?? null;

  // Compute star peak index & early morning sea-of-clouds peak index (05:00-06:00 fallback)
  const { starPeakIdx, socPeakIdx } = useMemo(() => {
    if (!selectedNight || selectedNight.hours.length === 0) {
      return { starPeakIdx: 0, socPeakIdx: 11 };
    }
    const sIdx = selectedNight.bestStarHour
      ? selectedNight.hours.findIndex((h) => h.displayHour === selectedNight.bestStarHour)
      : -1;
    const cIdx = selectedNight.bestSeaOfCloudsHour
      ? selectedNight.hours.findIndex((h) => h.displayHour === selectedNight.bestSeaOfCloudsHour)
      : -1;
    const fallbackStar = selectedNight.hours.findIndex((h) => h.hour === 23);
    const fallbackSoc = selectedNight.hours.findIndex((h) => h.hour === 5);

    return {
      starPeakIdx: sIdx >= 0 ? sIdx : fallbackStar >= 0 ? fallbackStar : 0,
      socPeakIdx: cIdx >= 0 ? cIdx : fallbackSoc >= 0 ? fallbackSoc : selectedNight.hours.length - 1,
    };
  }, [selectedNight]);

  // Reset selectedHourIdx to Star Peak when switching spot or night
  useEffect(() => {
    setSelectedHourIdx(starPeakIdx);
    setExpandedMobileRow(null);
  }, [spot.id, selectedNight?.nightId, starPeakIdx]);

  // Restore cached AI briefing from localStorage for offline/weak-signal mountain use
  useEffect(() => {
    if (!selectedNight) {
      setBriefingText(null);
      setBriefingSavedAt(null);
      setBriefingProvider(null);
      setBriefingModel(null);
      setBriefingError(null);
      return;
    }
    const cached = loadCachedBriefing(spot.id, selectedNight.nightId);
    if (cached) {
      setBriefingText(cached.text);
      setBriefingSavedAt(cached.savedAt);
      setBriefingProvider(cached.provider ?? 'gemini');
      setBriefingModel(cached.model ?? null);
      setBriefingError(null);
    } else {
      setBriefingText(null);
      setBriefingSavedAt(null);
      setBriefingProvider(null);
      setBriefingModel(null);
      setBriefingError(null);
    }
  }, [spot.id, selectedNight?.nightId]);

  const activeHour = selectedNight?.hours[selectedHourIdx] ?? selectedNight?.hours[0] ?? null;

  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinModalIntent, setPinModalIntent] = useState<'execute' | 'settings'>('execute');
  const [pinModalMessage, setPinModalMessage] = useState<string | null>(null);

  const openAiSettingsModal = () => {
    setPinModalIntent('settings');
    setPinModalMessage(null);
    setPinModalOpen(true);
  };

  const runBriefingWithAuth = async (auth?: AiAuthVerifiedResult) => {
    if (!selectedNight) return;
    setBriefingLoading(true);
    setBriefingError(null);
    try {
      const result = await requestShootingBriefing({
        spot,
        night: selectedNight,
        gearProfile,
        providerOverride: auth?.provider,
        pinOverride: auth?.pin,
        apiKeyOverride: auth?.apiKey,
        modelOverride: auth?.model,
      });
      const saved = saveCachedBriefing(spot.id, selectedNight.nightId, result.text, gearProfile, {
        provider: result.provider,
        model: result.model,
      });
      setBriefingText(saved.text);
      setBriefingSavedAt(saved.savedAt);
      setBriefingProvider(saved.provider ?? result.provider);
      setBriefingModel(saved.model ?? result.model);
      refreshAiConfig();
    } catch (err) {
      if (err instanceof PinRequiredError) {
        setPinModalIntent('execute');
        setPinModalMessage(err.message);
        setPinModalOpen(true);
      } else {
        setBriefingError(
          err instanceof Error ? err.message : 'ブリーフィング生成に失敗しました。再試行してください。'
        );
      }
    } finally {
      setBriefingLoading(false);
    }
  };

  const handleGenerateBriefing = () => {
    if (!selectedNight) return;
    if (!hasAiCredential()) {
      setPinModalIntent('execute');
      setPinModalMessage(null);
      setPinModalOpen(true);
      return;
    }
    void runBriefingWithAuth();
  };

  const handleCopyBriefing = async () => {
    if (!briefingText) return;
    try {
      await navigator.clipboard.writeText(briefingText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const saveGear = () => {
    onGearProfileChange(gearDraft.trim() || 'フルサイズ一眼 + 24mm F1.8 / 35mm F1.4');
    setEditingGear(false);
  };

  return (
    <div className="space-y-5">
      {/* Spot Information Bar */}
      <section className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] rounded-md p-3.5 sm:p-4">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--text-secondary)]">
              <span className="font-semibold text-[var(--accent-primary)]">
                {spot.category === 'local'
                  ? '星空・天の川スポット'
                  : '全国ベンチマーク'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{spot.region}</span>
              <span aria-hidden="true">·</span>
              <span>{spot.accessTime}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num text-[var(--text-primary)]">
                標高 {bundle?.elevation !== null && bundle?.elevation !== undefined ? `${Math.round(bundle.elevation)}m` : '--m'}
                {bundle?.basinElevation !== null && bundle?.basinElevation !== undefined
                  ? ` / 眼下 ${Math.round(bundle.basinElevation)}m`
                  : ''}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">
                {spot.lat.toFixed(4)}, {spot.lon.toFixed(4)}
              </span>
            </div>

            <h2 className="text-lg sm:text-xl font-semibold text-[var(--text-primary)] tracking-tight">
              {spot.name}
            </h2>

            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed max-w-4xl">
              {spot.memo}
            </p>
            {spot.sourceUrl && /^https?:\/\//i.test(spot.sourceUrl) && (
              <p className="text-xs">
                <a
                  href={spot.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[var(--accent-primary)] hover:underline"
                >
                  <span>公式情報・出典</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              </p>
            )}
            {spot.basinLat && spot.basinLon && (
              <p className="text-xs text-[var(--accent-amber)] font-mono-num">
                雲海比較座標: {spot.basinLabel || '眼下盆地'} ({spot.basinLat.toFixed(4)}, {spot.basinLon.toFixed(4)}) の実湿度・露点差を自動統合中
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              実気象データ更新
            </button>
          </div>
        </div>
      </section>

      {/* Loading / Error State */}
      {error && (
        <div className="border border-[var(--accent-rose)] bg-[var(--accent-rose-soft)] rounded-md p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm text-[var(--text-primary)]">
            <AlertTriangle className="w-4 h-4 text-[var(--accent-rose)] shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="px-3 py-1.5 text-xs font-medium rounded border border-[var(--accent-rose)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            再試行
          </button>
        </div>
      )}

      {loading && nights.length === 0 && (
        <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] rounded-md p-10 text-center space-y-2">
          <RefreshCw className="w-5 h-5 mx-auto animate-spin text-[var(--accent-primary)]" />
          <p className="text-sm text-[var(--text-secondary)]">
            Open-Meteo 8日分実気象データ（展望＋眼下座標）と天文計算を読み込んでいます…
          </p>
        </div>
      )}

      {/* 7-Day Night Summary Cards (with RealMoonPhaseSvg) */}
      {nights.length > 0 && selectedNight && activeHour && (
        <>
          <section aria-label="7日間の夜間サマリー">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <h3 className="text-xs font-semibold text-[var(--text-secondary)] tracking-wide">
                7日間 夜間〜翌朝サマリー（タップで詳細切替）
              </h3>
              <span className="text-[11px] font-mono-num text-[var(--text-muted)] whitespace-nowrap">
                8日分実予報取得済
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
              {nights.map((n, idx) => {
                const isSelected = idx === selectedNightIdx;
                return (
                  <button
                    key={n.nightId}
                    type="button"
                    onClick={() => setSelectedNightIdx(idx)}
                    className={`text-left p-2.5 sm:p-3 rounded-md border transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[var(--accent-primary)] bg-[var(--bg-surface-elevated)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 mb-2">
                      <span
                        className={`text-xs font-mono-num font-semibold whitespace-nowrap ${
                          n.isWeekendNight
                            ? 'text-[var(--accent-amber)]'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {n.eveningDateLabel}
                      </span>
                      <div className="inline-flex items-center gap-1 shrink-0">
                        <RealMoonPhaseSvg
                          moonAge={n.moonAge}
                          illumination={n.moonIllumination}
                          size={18}
                        />
                        <span className="text-[10px] font-mono-num text-[var(--text-muted)]">
                          {n.moonAge.toFixed(0)}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 mb-2">
                      <div>
                        <div className="text-[10px] text-[var(--text-muted)]">星空</div>
                        <div className={`text-lg font-mono-num font-bold leading-tight ${scoreColorClass(n.bestStarScore)}`}>
                          {n.bestStarScore}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[var(--text-muted)]">翌朝雲海</div>
                        <div className={`text-lg font-mono-num font-bold leading-tight ${scoreColorClass(n.bestSeaOfCloudsScore)}`}>
                          {n.bestSeaOfCloudsScore}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1 pt-2 border-t border-[var(--border-hairline)] text-[11px]">
                      <div className="flex items-center justify-between text-[var(--text-secondary)]">
                        <span>銀河コア</span>
                        <span className="font-mono-num text-[var(--text-primary)]">
                          {n.isMilkyWayOffSeason ? '冬期' : `${n.milkyWayCoreHours}h`}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[var(--text-secondary)]">結露</span>
                        <span className={`font-medium ${dewColorClass(n.maxDewLevel)}`}>
                          {dewBadgeText(n.maxDewLevel)}
                        </span>
                      </div>
                      {n.hasMilkyWayPrimeWindow && (
                        <div className="text-[10px] font-semibold text-[var(--accent-primary)] truncate">
                          ★ 天の川コア好機
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Observation & DSLR Gear Summary: Sky Emaki Bar + 2x2 Visual Instrument Cards */}
          <section
            aria-label="夜間機材・天文サマリー"
            className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] rounded-md p-3.5 sm:p-4 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-hairline)]">
              <div className="text-sm font-semibold text-[var(--text-primary)]">
                {selectedNight.eveningDateLabel} 夜 〜 {selectedNight.morningDateLabel} 朝 観測・機材サマリー
              </div>
              <div className="flex items-center gap-2 text-xs font-mono-num text-[var(--text-secondary)]">
                <RealMoonPhaseSvg
                  moonAge={selectedNight.moonAge}
                  illumination={selectedNight.moonIllumination}
                  size={18}
                />
                <span>
                  月齢 {selectedNight.moonAge.toFixed(1)} ({selectedNight.moonIllumination.toFixed(0)}%) · 月出 {selectedNight.moonriseLabel} / 月入 {selectedNight.moonsetLabel}
                </span>
              </div>
            </div>

            {/* Sky Transition Emaki Bar */}
            <SkyEmakiBar
              hours={selectedNight.hours}
              moonriseLabel={selectedNight.moonriseLabel}
              moonsetLabel={selectedNight.moonsetLabel}
              selectedIdx={selectedHourIdx}
              onSelectIdx={setSelectedHourIdx}
            />

            {/* 2x2 Visual Instrument Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Card 1: Dark Window + Moon & Milky Way */}
              <div className="p-3 rounded bg-[var(--bg-canvas)] border border-[var(--border-hairline)] flex items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                    ダークウィンドウ＆天の川中心部
                  </div>
                  <div className="text-lg font-mono-num font-bold text-[var(--text-primary)]">
                    暗夜 {selectedNight.darkWindowHours}h
                    <span className="text-xs font-normal text-[var(--text-secondary)] ml-2">
                      ({selectedNight.darkWindowRange})
                    </span>
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] leading-snug">
                    {selectedNight.milkyWayPeakTime ? (
                      <>
                        <span className="text-[var(--accent-primary)] font-mono-num font-semibold">
                          ピーク {selectedNight.milkyWayPeakTime} ({selectedNight.milkyWayPeakCompass}·{selectedNight.milkyWayPeakAlt?.toFixed(1)}°)
                        </span>{' '}
                        {selectedNight.milkyWaySeasonSummary}
                      </>
                    ) : (
                      selectedNight.milkyWaySeasonSummary
                    )}
                  </div>
                </div>
                <div className="flex flex-col items-center gap-1 shrink-0">
                  <RealMoonPhaseSvg
                    moonAge={selectedNight.moonAge}
                    illumination={selectedNight.moonIllumination}
                    size={42}
                  />
                  <span className="text-[10px] font-mono-num text-[var(--text-muted)]">
                    輝面{Math.round(selectedNight.moonIllumination)}%
                  </span>
                </div>
              </div>

              {/* Card 2: Lens Dew & Heater + Wh Battery Gauge */}
              <div className="p-3 rounded bg-[var(--bg-canvas)] border border-[var(--border-hairline)] flex items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                    レンズ結露＆ヒーター稼働目安 (7.5W)
                  </div>
                  <div className="text-lg font-mono-num font-bold text-[var(--text-primary)]">
                    {selectedNight.heaterRecommendedHours}h
                    <span className="text-sm font-mono-num text-[var(--accent-amber)] ml-2">
                      約 {selectedNight.heaterEstimatedWh.toFixed(1)} Wh
                    </span>
                  </div>
                  <div className="text-xs text-[var(--text-secondary)]">
                    最大判定:{' '}
                    <span className={`font-semibold ${dewColorClass(selectedNight.maxDewLevel)}`}>
                      {dewBadgeText(selectedNight.maxDewLevel)}
                    </span>
                    <span className="text-[var(--text-muted)]">（5V/1.5A USB給電換算）</span>
                  </div>
                </div>
                <LensHeaterIllustrationSvg
                  dewLevel={selectedNight.maxDewLevel}
                  estimatedWh={selectedNight.heaterEstimatedWh}
                />
              </div>

              {/* Card 3: Wind Speed, Tripod Shake & Lake Reflection */}
              <div className="p-3 rounded bg-[var(--bg-canvas)] border border-[var(--border-hairline)] flex items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                    長秒露光・三脚ブレ＆リフレクション
                  </div>
                  <div className="text-lg font-mono-num font-bold text-[var(--text-primary)]">
                    最大 {selectedNight.maxWindSpeed !== null ? `${selectedNight.maxWindSpeed.toFixed(1)} m/s` : '-- m/s'}
                  </div>
                  <div className="text-xs text-[var(--text-secondary)]">
                    {selectedNight.worstWindLevel === 'calm'
                      ? '無風（長秒露光◎・湖面逆さ星リフレクション好機）'
                      : selectedNight.worstWindLevel === 'light'
                        ? '微風（通常露光可）'
                        : selectedNight.worstWindLevel === 'moderate'
                          ? '風あり（三脚ストーンバッグ・ウェイト推奨）'
                          : '強風ブレ警戒（ローポジション必須・長焦点注意）'}
                  </div>
                </div>
                <WindTripodIllustrationSvg windLevel={selectedNight.worstWindLevel} />
              </div>

              {/* Card 4: Min Temp & Cold Battery / Zip-lock Pack-up */}
              <div className="p-3 rounded bg-[var(--bg-canvas)] border border-[var(--border-hairline)] flex items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                    夜間最低気温・バッテリー＆撤収対策
                  </div>
                  <div className="text-lg font-mono-num font-bold text-[var(--text-primary)]">
                    最低 {selectedNight.minTemp !== null ? `${selectedNight.minTemp.toFixed(1)} ℃` : '-- ℃'}
                  </div>
                  <div className="text-xs text-[var(--text-secondary)]">
                    {selectedNight.worstColdLevel === 'freezing'
                      ? '氷点下・凍結注意（暖かい車内前にジップロック密封必須）'
                      : selectedNight.worstColdLevel === 'cold'
                        ? '5℃以下（低温バッテリー消耗注意・予備電池保温）'
                        : '通常気温域（標準防寒で運用可）'}
                  </div>
                </div>
                <ColdBatteryIllustrationSvg
                  coldLevel={selectedNight.worstColdLevel}
                  minTemp={selectedNight.minTemp}
                />
              </div>
            </div>
          </section>

          {/* Visual Diagrams Suite: Shared Time Scrubber + Mountain Cross-Section + 360° Sky Compass */}
          <section aria-label="断面イラストおよび星空コンパス図" className="space-y-3">
            {/* Shared Time Scrubber */}
            <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] rounded-md px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center gap-2.5">
              <div className="flex items-center justify-between sm:justify-start gap-2.5 shrink-0">
                <span className="text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap">
                  図解時刻スライダー
                </span>
                <span className="px-2 py-0.5 rounded bg-[var(--accent-primary-soft)] border border-[var(--accent-primary)] text-xs font-mono-num font-bold text-[var(--accent-primary)] whitespace-nowrap">
                  {activeHour.displayHour}
                </span>
              </div>
              <div className="flex-1 flex items-center gap-2.5">
                <span className="text-[10px] font-mono-num text-[var(--text-muted)] shrink-0">18:00</span>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, selectedNight.hours.length - 1)}
                  step={1}
                  value={selectedHourIdx}
                  onChange={(e) => setSelectedHourIdx(Number(e.target.value))}
                  aria-label="断面図と星空コンパスの表示時刻を選択"
                  className="astro-slider flex-1"
                />
                <span className="text-[10px] font-mono-num text-[var(--text-muted)] shrink-0">09:00</span>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
              <MountainCrossSectionSvg
                spot={spot}
                hour={activeHour}
                elevation={bundle?.elevation ?? selectedNight.elevation}
                basinElevation={bundle?.basinElevation ?? null}
                isStarPeak={selectedHourIdx === starPeakIdx}
                isSocPeak={selectedHourIdx === socPeakIdx}
                onSelectStarPeak={() => setSelectedHourIdx(starPeakIdx)}
                onSelectSocPeak={() => setSelectedHourIdx(socPeakIdx)}
              />
              <SkyCompassSvg
                spot={spot}
                hour={activeHour}
                isMilkyWayOffSeason={selectedNight.isMilkyWayOffSeason}
              />
            </div>
          </section>

          {/* Responsive Full-Width Altitude & 3-Layer Cloud Chart */}
          <NightTimelineChart
            hours={selectedNight.hours}
            activeIndex={selectedHourIdx}
            onSelectIndex={setSelectedHourIdx}
          />

          {/* 18:00 - 09:00 Detailed Hourly Timeline (Compact Accordion Cards on Mobile / Full Table on Desktop) */}
          <section className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] rounded-md overflow-hidden">
            <div className="px-3.5 sm:px-4 py-3 border-b border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                1時間ごと詳細タイムライン（18:00〜翌09:00）
              </h3>
              <span className="text-[11px] text-[var(--text-secondary)]">
                <span className="lg:hidden">行タップで露点差・太陽高度・雲海詳細を展開</span>
                <span className="hidden lg:inline">04:00〜08:00は早朝雲海スコア算出帯 · クリックで上図連動</span>
              </span>
            </div>

            {/* Mobile & Tablet (< lg): 100%-Width Compact Illustrated Accordion Cards (ZERO horizontal overflow) */}
            <div className="lg:hidden divide-y divide-[var(--border-hairline)]">
              {selectedNight.hours.map((h, idx) => {
                const isSelected = selectedHourIdx === idx;
                const isExpanded = expandedMobileRow === idx;
                const isSocBand = h.hour >= 4 && h.hour <= 8;

                return (
                  <div
                    key={h.isoTime}
                    className={
                      isSelected
                        ? 'bg-[var(--bg-surface-elevated)]'
                        : h.isDarkWindow
                          ? 'bg-[var(--bg-surface)]'
                          : 'bg-[var(--bg-canvas)]'
                    }
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedHourIdx(idx);
                        setExpandedMobileRow(isExpanded ? null : idx);
                      }}
                      className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer"
                    >
                      {/* Left: Time + Dark/Moon status */}
                      <div className="w-[50px] shrink-0">
                        <div className="text-xs font-mono-num font-bold text-[var(--text-primary)]">
                          {h.displayHour}
                        </div>
                        <div className="flex items-center gap-1 mt-0.5">
                          {h.isDarkWindow ? (
                            <span className="text-[10px] font-semibold text-[var(--accent-primary)]">暗夜</span>
                          ) : h.isAstronomicalNight ? (
                            <Moon className="w-3 h-3 text-[var(--accent-amber)]" />
                          ) : (
                            <span className="text-[10px] text-[var(--text-muted)]">薄明</span>
                          )}
                          {h.isMilkyWayPrimeBadge && (
                            <span className="text-[10px] text-[var(--accent-primary)]">★</span>
                          )}
                        </div>
                      </div>

                      {/* Score Ring Gauge(s) */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        <MiniRingGauge
                          score={h.isAstronomicalNight ? h.starScore : null}
                          label="星空"
                          tone="primary"
                          size={38}
                        />
                        {isSocBand && (
                          <MiniRingGauge
                            score={h.seaOfCloudsScore}
                            label="雲海"
                            tone="amber"
                            size={38}
                          />
                        )}
                      </div>

                      {/* 3-tier Mini Cloud Layer Visual */}
                      <MiniCloudLayersSvg high={h.cloudHigh} mid={h.cloudMid} low={h.cloudLow} />

                      {/* Right: Dew Droplet / Wind / Temp Compact Readout */}
                      <div className="flex-1 min-w-0 text-right space-y-0.5">
                        <div className="inline-flex items-center justify-end gap-1 text-[11px] font-mono-num">
                          <Droplets className={`w-3 h-3 shrink-0 ${dewColorClass(h.dewAlert.level)}`} />
                          <span className={`font-semibold truncate ${dewColorClass(h.dewAlert.level)}`}>
                            {dewBadgeText(h.dewAlert.level)}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono-num text-[var(--text-secondary)] truncate">
                          {h.temp !== null ? `${h.temp.toFixed(1)}℃` : '--'} ·{' '}
                          {h.windSpeed !== null ? `${h.windSpeed.toFixed(1)}m/s` : '--'}
                        </div>
                      </div>

                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                      )}
                    </button>

                    {/* Expanded Detail Accordion */}
                    {isExpanded && (
                      <div className="px-3 pb-3 pt-2 border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 space-y-2 text-[11px]">
                        <div className="grid grid-cols-2 gap-2 font-mono-num">
                          <div>
                            <span className="text-[var(--text-muted)] block text-[10px]">雲量 (全 / 下·中·上)</span>
                            <span className="text-[var(--text-primary)]">
                              全{h.cloudTotal ?? '-'}% (下{h.cloudLow ?? '-'}/中{h.cloudMid ?? '-'}/上{h.cloudHigh ?? '-'}%)
                            </span>
                          </div>
                          <div>
                            <span className="text-[var(--text-muted)] block text-[10px]">太陽 / 月高度</span>
                            <span className="text-[var(--text-primary)]">
                              太陽 {h.sunAltitude.toFixed(1)}° / 月 {h.moonAltitude.toFixed(1)}°
                            </span>
                          </div>
                          <div>
                            <span className="text-[var(--text-muted)] block text-[10px]">湿度 / 露点差 ΔTd</span>
                            <span className="text-[var(--text-primary)]">
                              湿度{h.humidity ?? '-'}% · ΔTd {h.dewAlert.deltaTd !== null ? `${h.dewAlert.deltaTd.toFixed(1)}℃` : '--'}
                            </span>
                          </div>
                          <div>
                            <span className="text-[var(--text-muted)] block text-[10px]">銀河中心 (高度・方角)</span>
                            <span className="text-[var(--accent-primary)]">
                              {h.galacticAltitude.toFixed(1)}° · {h.galacticCompass}({Math.round(h.galacticAzimuth)}°)
                            </span>
                          </div>
                        </div>

                        <div className="space-y-1 pt-1.5 border-t border-[var(--border-hairline)] text-[var(--text-secondary)]">
                          <div>
                            <span className="text-[var(--text-muted)]">構図: </span>
                            <span className="text-[var(--text-primary)]">
                              {h.isDarkWindow
                                ? h.galacticAltitude >= 5
                                  ? h.compositionLabel
                                  : selectedNight.isMilkyWayOffSeason
                                    ? '中心部オフシーズン（冬の天の川・オリオン方面）'
                                    : '銀河中心 高度5°未満'
                                : '暗夜外'}
                            </span>
                          </div>
                          <div>
                            <span className="text-[var(--text-muted)]">結露対策: </span>
                            <span className={dewColorClass(h.dewAlert.level)}>{h.dewAlert.detail}</span>
                          </div>
                          <div>
                            <span className="text-[var(--text-muted)]">風・三脚: </span>
                            <span>{h.windDirLabel} {h.windSpeed !== null ? `${h.windSpeed.toFixed(1)}m/s` : '--'} — {h.windAlert.detail}</span>
                          </div>
                          {h.coldAlert.level !== 'normal' && (
                            <div className="text-[var(--accent-amber)]">
                              低温対策: {h.coldAlert.detail}
                            </div>
                          )}
                          {isSocBand && (
                            <div className="text-[var(--accent-amber)]">
                              雲海要因: {h.basinHumidity !== null ? `眼下湿度${Math.round(h.basinHumidity)}%(ΔTd ${h.basinDeltaTd?.toFixed(1) ?? '-'}℃) · ` : ''}
                              {h.seaOfCloudsFactors.length > 0 ? h.seaOfCloudsFactors.join(' · ') : '通常条件'}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Desktop (>= lg): High-Density Full Telemetry Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[11px] font-medium text-[var(--text-secondary)]">
                    <th className="py-2.5 px-3 whitespace-nowrap">時刻</th>
                    <th className="py-2.5 px-2.5 whitespace-nowrap">星空 / 雲海</th>
                    <th className="py-2.5 px-2.5 whitespace-nowrap">雲量 (全 / 下·中·上)</th>
                    <th className="py-2.5 px-2.5 whitespace-nowrap">月高度 / 暗夜</th>
                    <th className="py-2.5 px-2.5 whitespace-nowrap">銀河中心 (高度・方角・構図)</th>
                    <th className="py-2.5 px-2.5 whitespace-nowrap">気温 / ΔTd / 結露ヒーター</th>
                    <th className="py-2.5 px-2.5 whitespace-nowrap">風速 / 三脚ブレ</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">低温・雲海補足</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)] text-xs">
                  {selectedNight.hours.map((h, idx) => {
                    const isActive = selectedHourIdx === idx;
                    const isSocBand = h.hour >= 4 && h.hour <= 8;
                    return (
                      <tr
                        key={h.isoTime}
                        onClick={() => setSelectedHourIdx(idx)}
                        className={`transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-[var(--bg-hover)]'
                            : h.isDarkWindow
                              ? 'bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-elevated)]'
                              : 'bg-[var(--bg-canvas)] hover:bg-[var(--bg-surface)]'
                        }`}
                      >
                        <td className="py-2.5 px-3 font-mono-num whitespace-nowrap">
                          <div className="font-semibold text-[var(--text-primary)]">{h.displayHour}</div>
                          <div className="text-[10px] text-[var(--text-muted)]">
                            太陽 {h.sunAltitude.toFixed(0)}°
                          </div>
                        </td>

                        <td className="py-2.5 px-2.5 font-mono-num whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span className={`font-bold text-sm ${scoreColorClass(h.starScore)}`}>
                              {h.isAstronomicalNight ? `${h.starScore}` : '--'}
                            </span>
                            {isSocBand && h.seaOfCloudsScore !== null && (
                              <span className="inline-flex items-center gap-0.5 text-[var(--accent-amber)] font-semibold">
                                <CloudFog className="w-3 h-3" />
                                {h.seaOfCloudsScore}
                              </span>
                            )}
                          </div>
                          {h.isMilkyWayPrimeBadge && (
                            <div className="text-[10px] font-semibold text-[var(--accent-primary)]">
                              ★天の川コア好機
                            </div>
                          )}
                        </td>

                        <td className="py-2.5 px-2.5 font-mono-num whitespace-nowrap">
                          <div className="text-[var(--text-primary)] font-medium">
                            全 {h.cloudTotal !== null ? `${Math.round(h.cloudTotal)}%` : '--'}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)]">
                            下{h.cloudLow !== null ? Math.round(h.cloudLow) : '-'} / 中{h.cloudMid !== null ? Math.round(h.cloudMid) : '-'} / 上{h.cloudHigh !== null ? Math.round(h.cloudHigh) : '-'}
                          </div>
                        </td>

                        <td className="py-2.5 px-2.5 font-mono-num whitespace-nowrap">
                          <div className="text-[var(--text-primary)]">
                            月 {h.moonAltitude.toFixed(1)}°
                          </div>
                          <div
                            className={`text-[11px] ${
                              h.isDarkWindow
                                ? 'text-[var(--accent-primary)] font-medium'
                                : 'text-[var(--text-muted)]'
                            }`}
                          >
                            {h.isDarkWindow ? '暗夜ウィンドウ' : h.isAstronomicalNight ? '月光あり' : '薄明/昼'}
                          </div>
                        </td>

                        <td className="py-2.5 px-2.5">
                          <div className="font-mono-num text-[var(--text-primary)] whitespace-nowrap">
                            高度 {h.galacticAltitude.toFixed(1)}° · {h.galacticCompass} ({Math.round(h.galacticAzimuth)}°)
                          </div>
                          <div
                            className={`text-[11px] leading-snug ${
                              h.isMilkyWayCoreIdeal
                                ? 'text-[var(--accent-primary)] font-medium'
                                : h.isMilkyWayCoreTime
                                  ? 'text-[var(--text-primary)]'
                                  : 'text-[var(--text-muted)]'
                            }`}
                          >
                            {h.isDarkWindow
                              ? h.galacticAltitude >= 5
                                ? h.compositionLabel
                                : selectedNight.isMilkyWayOffSeason
                                  ? '中心部オフシーズン（冬の天の川・オリオン方面）'
                                  : '銀河中心 高度5°未満'
                              : '暗夜外'}
                          </div>
                        </td>

                        <td className="py-2.5 px-2.5">
                          <div className="font-mono-num text-[var(--text-primary)] whitespace-nowrap">
                            {h.temp !== null ? `${h.temp.toFixed(1)}℃` : '--'} · 湿度{h.humidity !== null ? `${Math.round(h.humidity)}%` : '--'} · ΔTd{' '}
                            {h.dewAlert.deltaTd !== null ? `${h.dewAlert.deltaTd.toFixed(1)}℃` : '--'}
                          </div>
                          <div className={`text-[11px] font-medium ${dewColorClass(h.dewAlert.level)}`}>
                            {h.dewAlert.shortLabel}
                          </div>
                        </td>

                        <td className="py-2.5 px-2.5 whitespace-nowrap">
                          <div className="font-mono-num text-[var(--text-primary)] inline-flex items-center gap-1">
                            <Wind className="w-3 h-3 text-[var(--text-muted)]" />
                            {h.windSpeed !== null ? `${h.windSpeed.toFixed(1)} m/s` : '--'} ({h.windDirLabel})
                          </div>
                          <div
                            className={`text-[11px] ${
                              h.windAlert.level === 'strong'
                                ? 'text-[var(--accent-rose)] font-medium'
                                : h.windAlert.level === 'moderate'
                                  ? 'text-[var(--accent-amber)]'
                                  : h.windAlert.level === 'calm'
                                    ? 'text-[var(--accent-emerald)]'
                                    : 'text-[var(--text-secondary)]'
                            }`}
                          >
                            {h.windAlert.shortLabel}
                          </div>
                        </td>

                        <td className="py-2.5 px-3">
                          <div className="space-y-0.5 text-[11px]">
                            {h.coldAlert.level !== 'normal' && (
                              <div
                                className={
                                  h.coldAlert.level === 'freezing'
                                    ? 'text-[var(--accent-rose)] font-semibold'
                                    : 'text-[var(--accent-amber)]'
                                }
                              >
                                {h.coldAlert.shortLabel}
                              </div>
                            )}
                            {isSocBand && h.basinHumidity !== null && (
                              <div className="font-mono-num text-[var(--accent-amber)]">
                                眼下湿度 {Math.round(h.basinHumidity)}% (ΔTd {h.basinDeltaTd?.toFixed(1) ?? '-'}℃)
                              </div>
                            )}
                            {isSocBand && h.seaOfCloudsFactors.length > 0 && (
                              <div className="text-[var(--text-secondary)]">
                                {h.seaOfCloudsFactors.slice(0, 2).join(' · ')}
                              </div>
                            )}
                            {!isSocBand && h.coldAlert.level === 'normal' && (
                              <span className="text-[var(--text-muted)]">
                                {h.precipitation !== null && h.precipitation > 0
                                  ? `降水 ${h.precipitation.toFixed(1)}mm`
                                  : '特記なし'}
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* AI On-Demand Shooting & Observation Briefing (with Offline Cache & Collapsible Section Cards) */}
          <section className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] rounded-md p-3.5 sm:p-4 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-[var(--border-hairline)]">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    AI 撮影＆観測ブリーフィング
                  </h3>
                  <span className="text-[11px] font-mono-num text-[var(--text-muted)]">
                    現在: {getProviderLabel(activeProvider)} · {activeModel}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  選択中のスポット（{spot.name}）・選択夜（{selectedNight.eveningDateLabel}）の実気象JSON、光害メモ、使用機材から5セクション構成の実戦プランを生成・端末保存します。
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={openAiSettingsModal}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium rounded border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5 shrink-0" />
                  <span>AI設定</span>
                </button>
                <button
                  type="button"
                  onClick={handleGenerateBriefing}
                  disabled={briefingLoading}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded border border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {briefingLoading ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                      {getProviderLabel(activeProvider)} 解析中…
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
                      {briefingText
                        ? `${getProviderLabel(activeProvider)} で再生成`
                        : `${getProviderLabel(activeProvider)} でブリーフィング生成`}
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Editable Camera Gear Profile */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-xs">
              <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                <Camera className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
                <span className="text-[var(--text-secondary)] shrink-0">前提機材:</span>
                {editingGear ? (
                  <input
                    type="text"
                    value={gearDraft}
                    onChange={(e) => setGearDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') saveGear();
                    }}
                    className="flex-1 min-w-0 bg-[var(--bg-surface)] border border-[var(--border-strong)] rounded px-2 py-1 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                    placeholder="例: Sony α7 III + 28mm F2.8 / 40mm F2.0"
                  />
                ) : (
                  <span className="font-mono-num text-[var(--text-primary)] font-medium break-words">
                    {gearProfile}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {editingGear ? (
                  <>
                    <button
                      type="button"
                      onClick={saveGear}
                      className="px-2.5 py-1 rounded border border-[var(--accent-primary)] text-[var(--accent-primary)] hover:bg-[var(--bg-hover)] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      保存
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setGearDraft(gearProfile);
                        setEditingGear(false);
                      }}
                      className="px-2.5 py-1 rounded border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      取消
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditingGear(true)}
                    className="px-2.5 py-1 rounded border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    機材を変更
                  </button>
                )}
              </div>
            </div>

            {briefingError && (
              <div className="p-3 rounded border border-[var(--accent-rose)] bg-[var(--accent-rose-soft)] text-xs text-[var(--text-primary)] flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <AlertTriangle className="w-4 h-4 text-[var(--accent-rose)] shrink-0" />
                  <span className="leading-relaxed">{briefingError}</span>
                </div>
                <button
                  type="button"
                  onClick={handleGenerateBriefing}
                  disabled={briefingLoading}
                  className="px-3 py-1.5 text-xs font-semibold rounded border border-[var(--accent-rose)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  再試行
                </button>
              </div>
            )}

            {briefingText ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-mono-num text-[var(--text-muted)] min-w-0">
                    <span className="px-2 py-0.5 rounded border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] text-[var(--accent-primary)] font-semibold">
                      {getProviderLabel(briefingProvider ?? 'gemini')}
                      {briefingModel ? ` · ${briefingModel}` : ''}
                    </span>
                    <span>
                      {spot.name} · {selectedNight.eveningDateLabel}夜 · ヒーター約{selectedNight.heaterEstimatedWh.toFixed(1)}Wh
                    </span>
                    {briefingSavedAt && (
                      <span className="text-[var(--accent-primary)]">
                        （{formatSavedTime(briefingSavedAt)}・オフライン保持済）
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyBriefing}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copied ? (
                      <Check className="w-3.5 h-3.5 text-[var(--accent-emerald)] shrink-0" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{copied ? 'コピー済' : 'テキストコピー'}</span>
                  </button>
                </div>

                <div className="p-2.5 sm:p-3 rounded bg-[var(--bg-canvas)] border border-[var(--border-hairline)]">
                  <MarkdownRenderer content={briefingText} asSectionCards />
                </div>
              </div>
            ) : (
              !briefingLoading && (
                <div className="p-4 rounded bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-xs text-[var(--text-secondary)] flex items-center gap-2.5">
                  <BatteryCharging className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                  <span>
                    ボタンを押した時のみ選択中の AI API（Gemini / OpenRouter）を呼び出し、成功した結果はスポット×日付ごとに自動キャッシュ（弱電波でも再表示可）されます。プロバイダー・API キー・モデルは
                    <button
                      type="button"
                      onClick={openAiSettingsModal}
                      className="underline text-[var(--accent-primary)] mx-1 cursor-pointer"
                    >
                      こちらから設定・変更
                    </button>
                    できます。
                  </span>
                </div>
              )
            )}
          </section>
        </>
      )}

      <PinPromptModal
        open={pinModalOpen}
        actionLabel="AI 撮影＆観測ブリーフィング生成"
        modeIntent={pinModalIntent}
        initialMessage={pinModalMessage}
        onClose={() => setPinModalOpen(false)}
        onSettingsSaved={refreshAiConfig}
        onVerified={(verifiedAuth) => {
          setPinModalOpen(false);
          refreshAiConfig();
          void runBriefingWithAuth(verifiedAuth);
        }}
      />
    </div>
  );
};
