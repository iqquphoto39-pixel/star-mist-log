import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Download,
  Edit3,
  ExternalLink,
  KeyRound,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  GeocodingResult,
  Spot,
  SpotCategory,
  SpotWeatherBundle,
  WeekendComparisonRow,
} from '../types/astro';
import { isValidSpot, parseLatLonPair, PRESET_SPOTS } from '../data/presets';
import { fetchSpotWeatherBundle, searchOpenMeteoLocations } from '../lib/openMeteo';
import { buildSevenNightForecasts } from '../lib/scoring';
import {
  getActiveModelForProvider,
  getProviderLabel,
  getSavedAiProvider,
  hasAiCredential,
  PinRequiredError,
  requestWeekendComparisonReport,
  type AiProvider,
} from '../lib/geminiClient';
import { MarkdownRenderer } from './MarkdownRenderer';
import { PinPromptModal, type AiAuthVerifiedResult } from './PinPromptModal';

interface SpotManagerTabProps {
  spots: Spot[];
  selectedSpotId: string;
  weatherCache: Record<string, SpotWeatherBundle>;
  gearProfile: string;
  onSelectSpotAndViewForecast: (spotId: string) => void;
  onSaveSpots: (spots: Spot[]) => void;
  onCacheBundle: (bundle: SpotWeatherBundle) => void;
}

interface SpotFormState {
  id: string | null;
  name: string;
  region: string;
  category: SpotCategory;
  accessTime: string;
  lat: string;
  lon: string;
  basinLat: string;
  basinLon: string;
  basinLabel: string;
  memo: string;
}

const EMPTY_FORM: SpotFormState = {
  id: null,
  name: '',
  region: '',
  category: 'local',
  accessTime: '車アクセス・目安メモ',
  lat: '',
  lon: '',
  basinLat: '',
  basinLon: '',
  basinLabel: '',
  memo: '',
};

export const SpotManagerTab: React.FC<SpotManagerTabProps> = ({
  spots,
  selectedSpotId,
  weatherCache,
  gearProfile,
  onSelectSpotAndViewForecast,
  onSaveSpots,
  onCacheBundle,
}) => {
  // Weekend comparison state
  const [compareGroup, setCompareGroup] = useState<'local' | 'all'>('local');
  const [comparisonRows, setComparisonRows] = useState<WeekendComparisonRow[]>([]);
  const [comparing, setComparing] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [aiReport, setAiReport] = useState<string | null>(null);
  const [aiReportMeta, setAiReportMeta] = useState<{ provider: AiProvider; model: string } | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [activeProvider, setActiveProvider] = useState<AiProvider>(() => getSavedAiProvider());
  const [activeModel, setActiveModel] = useState<string>(() => getActiveModelForProvider());

  const refreshAiConfig = () => {
    const provider = getSavedAiProvider();
    setActiveProvider(provider);
    setActiveModel(getActiveModelForProvider(provider));
  };

  // Spot editor state
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<SpotFormState>(EMPTY_FORM);
  const [pasteCoord, setPasteCoord] = useState('');
  const [pasteBasinCoord, setPasteBasinCoord] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Open-Meteo Geocoding search
  const [geoQuery, setGeoQuery] = useState('');
  const [geoResults, setGeoResults] = useState<GeocodingResult[]>([]);
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  // Reset confirmation (no window.confirm)
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const targetSpots =
    compareGroup === 'local' ? spots.filter((s) => s.category === 'local') : spots;

  const runWeekendBatchComparison = async () => {
    if (targetSpots.length === 0) {
      setCompareError('対象グループにスポットが登録されていません。');
      return;
    }
    setComparing(true);
    setCompareError(null);
    setAiReport(null);
    setAiReportMeta(null);
    setAiError(null);

    const results: WeekendComparisonRow[] = [];

    // Fetch in small parallel batches of 3 to stay fast and courteous to Open-Meteo
    for (let i = 0; i < targetSpots.length; i += 3) {
      const chunk = targetSpots.slice(i, i + 3);
      const chunkRows = await Promise.all(
        chunk.map(async (spot): Promise<WeekendComparisonRow> => {
          try {
            let bundle = weatherCache[spot.id];
            if (!bundle) {
              bundle = await fetchSpotWeatherBundle(spot);
              onCacheBundle(bundle);
            }
            const nights = buildSevenNightForecasts(spot, bundle);
            const fri = nights.find((n) => n.dayOfWeek === 5) ?? null;
            const sat = nights.find((n) => n.dayOfWeek === 6) ?? null;

            // Fallback if neither Fri nor Sat exists (rare edge), use first 2 nights
            const candidates = [fri, sat].filter(Boolean);
            const fallback = candidates.length > 0 ? candidates : nights.slice(0, 2);

            let bestStar = 0;
            let bestSoc = 0;
            let bestNightLabel = '--';
            let bestCombined = -1;
            let mwIdeal = 0;
            let heaterWh = 0;
            let minTemp: number | null = null;

            for (const n of fallback) {
              if (!n) continue;
              bestStar = Math.max(bestStar, n.bestStarScore);
              bestSoc = Math.max(bestSoc, n.bestSeaOfCloudsScore);
              mwIdeal = Math.max(mwIdeal, n.milkyWayIdealHours);
              heaterWh = Math.max(heaterWh, n.heaterEstimatedWh);
              if (n.minTemp !== null) {
                minTemp = minTemp === null ? n.minTemp : Math.min(minTemp, n.minTemp);
              }
              const comb = Math.round(n.bestStarScore * 0.55 + n.bestSeaOfCloudsScore * 0.45);
              if (comb > bestCombined) {
                bestCombined = comb;
                bestNightLabel = n.eveningDateLabel;
              }
            }

            return {
              spot,
              elevation: bundle.elevation,
              fridayNight: fri,
              saturdayNight: sat,
              bestNightLabel,
              bestStarScore: bestStar,
              bestSeaOfCloudsScore: bestSoc,
              combinedScore: Math.max(0, bestCombined),
              milkyWayIdealHours: mwIdeal,
              heaterWh,
              minTemp,
            };
          } catch (err) {
            return {
              spot,
              elevation: null,
              fridayNight: null,
              saturdayNight: null,
              bestNightLabel: '--',
              bestStarScore: 0,
              bestSeaOfCloudsScore: 0,
              combinedScore: 0,
              milkyWayIdealHours: 0,
              heaterWh: 0,
              minTemp: null,
              error: err instanceof Error ? err.message : '取得失敗',
            };
          }
        })
      );
      results.push(...chunkRows);
    }

    results.sort((a, b) => b.combinedScore - a.combinedScore);
    setComparisonRows(results);
    setComparing(false);
  };

  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinModalIntent, setPinModalIntent] = useState<'execute' | 'settings'>('execute');
  const [pinModalMessage, setPinModalMessage] = useState<string | null>(null);

  const openAiSettingsModal = () => {
    setPinModalIntent('settings');
    setPinModalMessage(null);
    setPinModalOpen(true);
  };

  const runWeekendAiWithAuth = async (auth?: AiAuthVerifiedResult) => {
    if (comparisonRows.length === 0) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const groupLabel =
        compareGroup === 'local'
          ? '星空・天の川スポット'
          : '全スポット（星空・天の川＋全国ベンチマーク）';
      const result = await requestWeekendComparisonReport({
        groupLabel,
        rows: comparisonRows,
        gearProfile,
        providerOverride: auth?.provider,
        pinOverride: auth?.pin,
        apiKeyOverride: auth?.apiKey,
        modelOverride: auth?.model,
      });
      setAiReport(result.text);
      setAiReportMeta({ provider: result.provider, model: result.model });
      refreshAiConfig();
    } catch (err) {
      if (err instanceof PinRequiredError) {
        setPinModalIntent('execute');
        setPinModalMessage(err.message);
        setPinModalOpen(true);
      } else {
        setAiError(err instanceof Error ? err.message : 'AI横断比較に失敗しました。');
      }
    } finally {
      setAiLoading(false);
    }
  };

  const handleGenerateWeekendAi = () => {
    if (comparisonRows.length === 0) return;
    if (!hasAiCredential()) {
      setPinModalIntent('execute');
      setPinModalMessage(null);
      setPinModalOpen(true);
      return;
    }
    void runWeekendAiWithAuth();
  };

  const handlePasteMainCoord = (val: string) => {
    setPasteCoord(val);
    const parsed = parseLatLonPair(val);
    if (parsed) {
      setForm((prev) => ({
        ...prev,
        lat: String(parsed.lat),
        lon: String(parsed.lon),
      }));
    }
  };

  const handlePasteBasinCoord = (val: string) => {
    setPasteBasinCoord(val);
    const parsed = parseLatLonPair(val);
    if (parsed) {
      setForm((prev) => ({
        ...prev,
        basinLat: String(parsed.lat),
        basinLon: String(parsed.lon),
      }));
    }
  };

  const handleGeoSearch = async () => {
    if (!geoQuery.trim()) return;
    setGeoLoading(true);
    setGeoError(null);
    try {
      const res = await searchOpenMeteoLocations(geoQuery);
      setGeoResults(res);
      if (res.length === 0) {
        setGeoError('該当する地名が見つかりませんでした。');
      }
    } catch (err) {
      setGeoError(err instanceof Error ? err.message : '地名検索に失敗しました。');
    } finally {
      setGeoLoading(false);
    }
  };

  const applyGeoResult = (r: GeocodingResult) => {
    setForm((prev) => ({
      ...prev,
      name: prev.name || r.name,
      region: [r.admin1, r.admin2].filter(Boolean).join(' ') || r.country || prev.region,
      lat: String(Math.round(r.latitude * 10000) / 10000),
      lon: String(Math.round(r.longitude * 10000) / 10000),
    }));
    setGeoResults([]);
  };

  const openAddForm = () => {
    setForm(EMPTY_FORM);
    setPasteCoord('');
    setPasteBasinCoord('');
    setFormError(null);
    setGeoQuery('');
    setGeoResults([]);
    setFormOpen(true);
  };

  const openEditForm = (s: Spot) => {
    setForm({
      id: s.id,
      name: s.name,
      region: s.region,
      category: s.category,
      accessTime: s.accessTime,
      lat: String(s.lat),
      lon: String(s.lon),
      basinLat: s.basinLat !== null && s.basinLat !== undefined ? String(s.basinLat) : '',
      basinLon: s.basinLon !== null && s.basinLon !== undefined ? String(s.basinLon) : '',
      basinLabel: s.basinLabel || '',
      memo: s.memo,
    });
    setPasteCoord(`${s.lat}, ${s.lon}`);
    setPasteBasinCoord(
      s.basinLat !== null && s.basinLat !== undefined && s.basinLon !== null && s.basinLon !== undefined
        ? `${s.basinLat}, ${s.basinLon}`
        : ''
    );
    setFormError(null);
    setFormOpen(true);
  };

  const handleSaveSpot = (e: React.FormEvent) => {
    e.preventDefault();
    const lat = Number(form.lat);
    const lon = Number(form.lon);
    if (!form.name.trim()) {
      setFormError('スポット名を入力してください。');
      return;
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      setFormError('正しい緯度・経度を入力してください（例: 34.6720, 133.5454）。');
      return;
    }

    let basinLat: number | null = null;
    let basinLon: number | null = null;
    if (form.basinLat.trim() || form.basinLon.trim()) {
      const bLat = Number(form.basinLat);
      const bLon = Number(form.basinLon);
      if (!Number.isFinite(bLat) || !Number.isFinite(bLon)) {
        setFormError('眼下（盆地）座標は緯度・経度の両方を数値で入力してください。');
        return;
      }
      basinLat = bLat;
      basinLon = bLon;
    }

    const existingSpot = form.id ? spots.find((s) => s.id === form.id) : undefined;
    const spotObj: Spot = {
      id: form.id || `spot-${Date.now()}`,
      name: form.name.trim(),
      region: form.region.trim() || '日本',
      category: form.category,
      accessTime: form.accessTime.trim() || '移動時間未設定',
      lat,
      lon,
      basinLat,
      basinLon,
      basinLabel: form.basinLabel.trim(),
      memo: form.memo.trim() || '光害・ロケーションメモ未登録',
      ...(existingSpot?.sourceUrl ? { sourceUrl: existingSpot.sourceUrl } : {}),
    };

    const nextSpots = form.id
      ? spots.map((s) => (s.id === form.id ? spotObj : s))
      : [...spots, spotObj];

    onSaveSpots(nextSpots);
    setFormOpen(false);
    setStatusMessage(`「${spotObj.name}」を保存しました。`);
    setTimeout(() => setStatusMessage(null), 3000);
  };

  const handleDeleteSpot = (spotId: string) => {
    if (spots.length <= 1) {
      setStatusMessage('最低1件のスポットを残す必要があります。');
      setTimeout(() => setStatusMessage(null), 3000);
      return;
    }
    const target = spots.find((s) => s.id === spotId);
    onSaveSpots(spots.filter((s) => s.id !== spotId));
    setStatusMessage(`「${target?.name ?? 'スポット'}」を削除しました。`);
    setTimeout(() => setStatusMessage(null), 3000);
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(spots, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hoshigiri-spots-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage('スポット設定JSONをエクスポートしました。');
    setTimeout(() => setStatusMessage(null), 3000);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!Array.isArray(parsed)) {
          throw new Error('JSON配列形式ではありません。');
        }
        const valid = parsed.filter(isValidSpot);
        if (valid.length === 0) {
          throw new Error('有効なスポットデータが含まれていません。');
        }
        onSaveSpots(valid);
        setStatusMessage(`${valid.length}件のスポットをインポートしました。`);
        setTimeout(() => setStatusMessage(null), 3500);
      } catch (err) {
        setStatusMessage(
          `インポート失敗: ${err instanceof Error ? err.message : 'JSON解析エラー'}`
        );
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleResetPresets = () => {
    onSaveSpots(PRESET_SPOTS);
    setConfirmReset(false);
    setStatusMessage(`初期プリセット（${PRESET_SPOTS.length}スポット）にリセットしました。`);
    setTimeout(() => setStatusMessage(null), 3000);
  };

  return (
    <div className="space-y-6">
      {/* Section 1: Weekend Batch Cross-Comparison */}
      <section className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] rounded-md p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-[var(--border-hairline)]">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              週末ベストスポット横断比較（金夜〜土朝 / 土夜〜日朝）
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              グループ内の全スポットのOpen-Meteo実データを一括取得し、天の川・雲海スコアを横断比較します。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Group Segmented Toggle */}
            <div className="inline-flex rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  setCompareGroup('local');
                  setComparisonRows([]);
                  setAiReport(null);
                  setAiReportMeta(null);
                }}
                className={`px-3 py-1.5 rounded transition-colors whitespace-nowrap cursor-pointer ${
                  compareGroup === 'local'
                    ? 'bg-[var(--bg-surface-elevated)] text-[var(--accent-primary)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                星空スポットのみ ({spots.filter((s) => s.category === 'local').length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setCompareGroup('all');
                  setComparisonRows([]);
                  setAiReport(null);
                  setAiReportMeta(null);
                }}
                className={`px-3 py-1.5 rounded transition-colors whitespace-nowrap cursor-pointer ${
                  compareGroup === 'all'
                    ? 'bg-[var(--bg-surface-elevated)] text-[var(--accent-primary)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                全スポット ({spots.length})
              </button>
            </div>

            <button
              type="button"
              onClick={runWeekendBatchComparison}
              disabled={comparing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded border border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${comparing ? 'animate-spin' : ''}`} />
              {comparing ? '実データ一括取得中…' : '週末データを一括取得＆比較'}
            </button>
          </div>
        </div>

        {compareError && (
          <div className="p-3 rounded border border-[var(--accent-rose)] bg-[var(--accent-rose-soft)] text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[var(--accent-rose)] shrink-0" />
            <span>{compareError}</span>
          </div>
        )}

        {comparisonRows.length > 0 ? (
          <div className="space-y-4">
            <div className="overflow-x-auto border border-[var(--border-hairline)] rounded">
              <table className="w-full text-left border-collapse min-w-[820px] text-xs">
                <thead>
                  <tr className="bg-[var(--bg-canvas)] border-b border-[var(--border-hairline)] text-[11px] text-[var(--text-secondary)]">
                    <th className="py-2.5 px-3">順位 / スポット</th>
                    <th className="py-2.5 px-2.5">総合</th>
                    <th className="py-2.5 px-2.5">金曜夜 (星 / 朝雲海)</th>
                    <th className="py-2.5 px-2.5">土曜夜 (星 / 朝雲海)</th>
                    <th className="py-2.5 px-2.5">銀河10°+ / ヒーターWh</th>
                    <th className="py-2.5 px-2.5">最低気温</th>
                    <th className="py-2.5 px-3 text-right">詳細</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {comparisonRows.map((row, idx) => (
                    <tr key={row.spot.id} className="hover:bg-[var(--bg-surface-elevated)]">
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-num font-bold text-[var(--accent-primary)]">
                            #{idx + 1}
                          </span>
                          <div>
                            <div className="font-semibold text-[var(--text-primary)]">
                              {row.spot.name}
                            </div>
                            <div className="text-[11px] text-[var(--text-muted)]">
                              {row.spot.accessTime} · 標高
                              {row.elevation !== null ? `${Math.round(row.elevation)}m` : '--m'}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-2.5 px-2.5 font-mono-num">
                        {row.error ? (
                          <span className="text-[var(--accent-rose)]">{row.error}</span>
                        ) : (
                          <div>
                            <span className="text-base font-bold text-[var(--accent-primary)]">
                              {row.combinedScore}
                            </span>
                            <div className="text-[10px] text-[var(--text-muted)]">
                              本命: {row.bestNightLabel}
                            </div>
                          </div>
                        )}
                      </td>

                      <td className="py-2.5 px-2.5 font-mono-num">
                        {row.fridayNight ? (
                          <div>
                            <span className="text-[var(--text-primary)] font-semibold">
                              星 {row.fridayNight.bestStarScore}
                            </span>
                            <span className="text-[var(--text-muted)] mx-1">/</span>
                            <span className="text-[var(--accent-amber)] font-semibold">
                              雲海 {row.fridayNight.bestSeaOfCloudsScore}
                            </span>
                            <div className="text-[10px] text-[var(--text-muted)]">
                              {row.fridayNight.eveningDateLabel}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[var(--text-muted)]">--</span>
                        )}
                      </td>

                      <td className="py-2.5 px-2.5 font-mono-num">
                        {row.saturdayNight ? (
                          <div>
                            <span className="text-[var(--text-primary)] font-semibold">
                              星 {row.saturdayNight.bestStarScore}
                            </span>
                            <span className="text-[var(--text-muted)] mx-1">/</span>
                            <span className="text-[var(--accent-amber)] font-semibold">
                              雲海 {row.saturdayNight.bestSeaOfCloudsScore}
                            </span>
                            <div className="text-[10px] text-[var(--text-muted)]">
                              {row.saturdayNight.eveningDateLabel}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[var(--text-muted)]">--</span>
                        )}
                      </td>

                      <td className="py-2.5 px-2.5 font-mono-num">
                        <div className="text-[var(--text-primary)]">
                          銀河 {row.milkyWayIdealHours}h
                        </div>
                        <div className="text-[11px] text-[var(--accent-amber)]">
                          約 {row.heaterWh.toFixed(1)} Wh
                        </div>
                      </td>

                      <td className="py-2.5 px-2.5 font-mono-num text-[var(--text-primary)]">
                        {row.minTemp !== null ? `${row.minTemp.toFixed(1)}℃` : '--'}
                      </td>

                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => onSelectSpotAndViewForecast(row.spot.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[var(--border-strong)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] whitespace-nowrap cursor-pointer"
                        >
                          詳細予報
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* AI Weekend Cross-Comparison Action */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
              <div className="space-y-0.5">
                <p className="text-xs text-[var(--text-secondary)]">
                  取得済みの週末実データと各スポットの光害メモをもとに、日帰り・車中泊ベストスポットをAIがランキング提案します（Gemini / OpenRouter のご自身のAPIキーで実行可能）。
                </p>
                <p className="text-[11px] font-mono-num text-[var(--text-muted)]">
                  現在: {getProviderLabel(activeProvider)} · {activeModel}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={openAiSettingsModal}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5 shrink-0" />
                  <span>AI設定</span>
                </button>
                <button
                  type="button"
                  onClick={handleGenerateWeekendAi}
                  disabled={aiLoading}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded border border-[var(--accent-amber)] bg-[var(--accent-amber-soft)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {aiLoading ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      {getProviderLabel(activeProvider)} 横断ランキング作成中…
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5 text-[var(--accent-amber)]" />
                      {getProviderLabel(activeProvider)} 週末横断レコメンド生成
                    </>
                  )}
                </button>
              </div>
            </div>

            {aiError && (
              <div className="p-3 rounded border border-[var(--accent-rose)] bg-[var(--accent-rose-soft)] text-xs flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <AlertTriangle className="w-4 h-4 text-[var(--accent-rose)] shrink-0" />
                  <span>{aiError}</span>
                </div>
                <button
                  type="button"
                  onClick={handleGenerateWeekendAi}
                  disabled={aiLoading}
                  className="px-3 py-1.5 text-xs font-semibold rounded border border-[var(--accent-rose)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  再試行
                </button>
              </div>
            )}

            {aiReport && (
              <div className="space-y-2.5">
                {aiReportMeta && (
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-num text-[var(--text-muted)]">
                    <span className="px-2 py-0.5 rounded border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] text-[var(--accent-amber)] font-semibold">
                      {getProviderLabel(aiReportMeta.provider)} · {aiReportMeta.model}
                    </span>
                    <span>週末横断レコメンド生成結果</span>
                  </div>
                )}
                <div className="p-2.5 sm:p-3 rounded bg-[var(--bg-canvas)] border border-[var(--border-hairline)]">
                  <MarkdownRenderer content={aiReport} asSectionCards />
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="p-6 rounded bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-center text-xs text-[var(--text-secondary)]">
            「週末データを一括取得＆比較」を押すと、選択グループの最新週末予報をOpen-Meteoから実取得してランキング表を作成します。
          </div>
        )}
      </section>

      {/* Section 2: Spot Management CRUD + Backup */}
      <section className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] rounded-md p-4 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-[var(--border-hairline)]">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              登録スポット管理（localStorage自動保存・JSON入出力）
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Googleマップの「緯度, 経度」1行ペーストや地名検索、眼下盆地座標・光害メモの編集に対応
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openAddForm}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded border border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              スポット追加
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              JSON出力
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] whitespace-nowrap cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              JSON読込
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportJson}
              className="hidden"
            />
            {confirmReset ? (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[var(--accent-rose)] bg-[var(--accent-rose-soft)] text-xs">
                <span>初期{PRESET_SPOTS.length}件に戻しますか？</span>
                <button
                  type="button"
                  onClick={handleResetPresets}
                  className="font-semibold text-[var(--accent-rose)] underline cursor-pointer"
                >
                  実行
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="text-[var(--text-secondary)] cursor-pointer"
                >
                  取消
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--accent-rose)] hover:border-[var(--accent-rose)] whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                初期プリセットに戻す
              </button>
            )}
          </div>
        </div>

        {statusMessage && (
          <div className="px-3 py-2 rounded border border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-xs text-[var(--text-primary)]">
            {statusMessage}
          </div>
        )}

        {/* Add / Edit Spot Form */}
        {formOpen && (
          <form
            onSubmit={handleSaveSpot}
            className="p-4 rounded bg-[var(--bg-canvas)] border border-[var(--border-strong)] space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                {form.id ? 'スポットを編集' : '新しいスポットを追加'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                閉じる
              </button>
            </div>

            {/* Open-Meteo Geocoding Search */}
            <div className="space-y-2 pb-3 border-b border-[var(--border-hairline)]">
              <label className="block text-xs font-medium text-[var(--text-secondary)]">
                地名検索（Open-Meteo Geocoding API で座標自動入力）
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={geoQuery}
                  onChange={(e) => setGeoQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleGeoSearch();
                    }
                  }}
                  placeholder="例: 美星町、野辺山、高千穂"
                  className="flex-1 px-3 py-2 text-xs rounded bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                />
                <button
                  type="button"
                  onClick={handleGeoSearch}
                  disabled={geoLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] whitespace-nowrap cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5" />
                  {geoLoading ? '検索中…' : '地名検索'}
                </button>
              </div>
              {geoError && <p className="text-xs text-[var(--accent-rose)]">{geoError}</p>}
              {geoResults.length > 0 && (
                <div className="divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)] rounded bg-[var(--bg-surface)]">
                  {geoResults.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => applyGeoResult(r)}
                      className="w-full px-3 py-2 text-left text-xs hover:bg-[var(--bg-hover)] flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="text-[var(--text-primary)] font-medium">
                        {r.name}
                        <span className="text-[var(--text-secondary)] font-normal ml-2">
                          {[r.admin1, r.admin2, r.country].filter(Boolean).join(' / ')}
                        </span>
                      </span>
                      <span className="font-mono-num text-[var(--accent-primary)] shrink-0">
                        {r.latitude.toFixed(4)}, {r.longitude.toFixed(4)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[var(--text-secondary)] mb-1">スポット名 *</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="例: 美星天文台 周辺"
                  className="w-full px-3 py-2 rounded bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                />
              </div>

              <div>
                <label className="block text-[var(--text-secondary)] mb-1">エリア・自治体</label>
                <input
                  type="text"
                  value={form.region}
                  onChange={(e) => setForm({ ...form, region: e.target.value })}
                  placeholder="例: 岡山県井原市美星町"
                  className="w-full px-3 py-2 rounded bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                />
              </div>

              <div>
                <label className="block text-[var(--text-secondary)] mb-1">カテゴリ</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value as SpotCategory })}
                  className="w-full px-3 py-2 rounded bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                >
                  <option value="local">星空・天の川スポット</option>
                  <option value="benchmark">全国ベンチマーク</option>
                </select>
              </div>

              <div>
                <label className="block text-[var(--text-secondary)] mb-1">
                  アクセス目安／特徴ラベル
                </label>
                <input
                  type="text"
                  value={form.accessTime}
                  onChange={(e) => setForm({ ...form, accessTime: e.target.value })}
                  placeholder="例: 最寄りICから約30分・24h駐車可"
                  className="w-full px-3 py-2 rounded bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                />
              </div>

              {/* 1-Line Google Maps Paste for Lookout Coordinate */}
              <div className="md:col-span-2 grid grid-cols-1 md:grid-cols-3 gap-2.5 p-3 rounded bg-[var(--bg-surface)] border border-[var(--border-hairline)]">
                <div>
                  <label className="block text-[var(--accent-primary)] font-medium mb-1">
                    展望座標 1行ペースト (Googleマップ)
                  </label>
                  <input
                    type="text"
                    value={pasteCoord}
                    onChange={(e) => handlePasteMainCoord(e.target.value)}
                    placeholder="34.6720, 133.5454"
                    className="w-full px-2.5 py-1.5 font-mono-num rounded bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-[var(--text-secondary)] mb-1">緯度 (Latitude) *</label>
                  <input
                    type="text"
                    required
                    value={form.lat}
                    onChange={(e) => setForm({ ...form, lat: e.target.value })}
                    className="w-full px-2.5 py-1.5 font-mono-num rounded bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-[var(--text-secondary)] mb-1">経度 (Longitude) *</label>
                  <input
                    type="text"
                    required
                    value={form.lon}
                    onChange={(e) => setForm({ ...form, lon: e.target.value })}
                    className="w-full px-2.5 py-1.5 font-mono-num rounded bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)]"
                  />
                </div>
              </div>

              {/* Optional Basin Coordinate for Sea of Clouds */}
              <div className="md:col-span-2 grid grid-cols-1 md:grid-cols-4 gap-2.5 p-3 rounded bg-[var(--bg-surface)] border border-[var(--border-hairline)]">
                <div>
                  <label className="block text-[var(--accent-amber)] font-medium mb-1">
                    眼下（盆地）1行ペースト（任意）
                  </label>
                  <input
                    type="text"
                    value={pasteBasinCoord}
                    onChange={(e) => handlePasteBasinCoord(e.target.value)}
                    placeholder="43.6333, 144.3333"
                    className="w-full px-2.5 py-1.5 font-mono-num rounded bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-[var(--text-secondary)] mb-1">眼下ラベル</label>
                  <input
                    type="text"
                    value={form.basinLabel}
                    onChange={(e) => setForm({ ...form, basinLabel: e.target.value })}
                    placeholder="例: 眼下（屈斜路湖面）"
                    className="w-full px-2.5 py-1.5 rounded bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-[var(--text-secondary)] mb-1">眼下 緯度</label>
                  <input
                    type="text"
                    value={form.basinLat}
                    onChange={(e) => setForm({ ...form, basinLat: e.target.value })}
                    className="w-full px-2.5 py-1.5 font-mono-num rounded bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-[var(--text-secondary)] mb-1">眼下 経度</label>
                  <input
                    type="text"
                    value={form.basinLon}
                    onChange={(e) => setForm({ ...form, basinLon: e.target.value })}
                    className="w-full px-2.5 py-1.5 font-mono-num rounded bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)]"
                  />
                </div>
              </div>

              <div className="md:col-span-2">
                <label className="block text-[var(--text-secondary)] mb-1">
                  光害・駐車・ロケーションメモ（AIブリーフィングに反映）
                </label>
                <textarea
                  rows={3}
                  value={form.memo}
                  onChange={(e) => setForm({ ...form, memo: e.target.value })}
                  placeholder="光害の方角、24時間駐車の可否、雲海の発生傾向などを記入"
                  className="w-full px-3 py-2 rounded bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                />
              </div>
            </div>

            {formError && <p className="text-xs text-[var(--accent-rose)]">{formError}</p>}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="px-3.5 py-2 text-xs rounded border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                キャンセル
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded border border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                スポットを保存
              </button>
            </div>
          </form>
        )}

        {/* Registered Spots List */}
        <div className="divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)] rounded">
          {spots.map((s) => {
            const isCurrent = s.id === selectedSpotId;
            return (
              <div
                key={s.id}
                className={`p-3.5 flex flex-col md:flex-row md:items-start justify-between gap-3 ${
                  isCurrent ? 'bg-[var(--bg-surface-elevated)]' : 'bg-[var(--bg-canvas)]'
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--text-secondary)]">
                    <span
                      className={
                        s.category === 'local'
                          ? 'text-[var(--accent-primary)] font-semibold'
                          : 'text-[var(--accent-amber)] font-semibold'
                      }
                    >
                      {s.category === 'local' ? '星空・天の川スポット' : '全国ベンチマーク'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{s.region}</span>
                    <span aria-hidden="true">·</span>
                    <span>{s.accessTime}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">
                      {s.lat.toFixed(4)}, {s.lon.toFixed(4)}
                    </span>
                    {s.basinLat && s.basinLon && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num text-[var(--accent-amber)]">
                          眼下座標登録済
                        </span>
                      </>
                    )}
                  </div>
                  <div className="text-sm font-semibold text-[var(--text-primary)]">{s.name}</div>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{s.memo}</p>
                  {s.sourceUrl && /^https?:\/\//i.test(s.sourceUrl) && (
                    <a
                      href={s.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-[var(--accent-primary)] hover:underline"
                    >
                      <span>公式情報・出典</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSelectSpotAndViewForecast(s.id)}
                    className="px-2.5 py-1.5 text-xs font-medium rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] whitespace-nowrap cursor-pointer"
                  >
                    予報を見る
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditForm(s)}
                    aria-label={`${s.name}を編集`}
                    className="p-1.5 rounded border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteSpot(s.id)}
                    aria-label={`${s.name}を削除`}
                    className="p-1.5 rounded border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--accent-rose)] hover:border-[var(--accent-rose)] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <PinPromptModal
        open={pinModalOpen}
        actionLabel="AI 週末横断レコメンド生成"
        modeIntent={pinModalIntent}
        initialMessage={pinModalMessage}
        onClose={() => setPinModalOpen(false)}
        onSettingsSaved={refreshAiConfig}
        onVerified={(verifiedAuth) => {
          setPinModalOpen(false);
          refreshAiConfig();
          void runWeekendAiWithAuth(verifiedAuth);
        }}
      />
    </div>
  );
};
