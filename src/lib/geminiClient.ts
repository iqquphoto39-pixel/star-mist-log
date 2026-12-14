import type { NightForecastSummary, Spot, WeekendComparisonRow } from '../types/astro';
import {
  buildBriefingPrompts,
  buildWeekendComparePrompts,
  DEFAULT_GEMINI_MODEL,
} from './geminiPrompts';

export type AiProvider = 'gemini' | 'openrouter';

const BRIEFING_CACHE_KEY = 'hoshigiri_briefing_cache_v1';
const APP_PIN_STORAGE_KEY = 'hoshigiri_app_pin_v1';
const GEMINI_API_KEY_STORAGE_KEY = 'hoshigiri_gemini_api_key_v1'; // pragma: allowlist secret
const GEMINI_MODEL_STORAGE_KEY = 'hoshigiri_gemini_model_v1';
const AI_PROVIDER_STORAGE_KEY = 'hoshigiri_ai_provider_v1';
const OPENROUTER_API_KEY_STORAGE_KEY = 'hoshigiri_openrouter_api_key_v1'; // pragma: allowlist secret
const OPENROUTER_MODEL_STORAGE_KEY = 'hoshigiri_openrouter_model_v1';
const CLIENT_TIMEOUT_MS = 110_000;
const OPENROUTER_ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';

export const DEFAULT_OPENROUTER_MODEL = 'openrouter/free';

export const AVAILABLE_GEMINI_MODELS = [
  { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash（推奨・高速／無料枠対応）' },
  { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro（高精度）' },
  { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash' },
] as const;

export const AVAILABLE_OPENROUTER_MODELS = [
  { id: 'openrouter/free', label: 'openrouter/free（推奨・無料モデル自動選択）' },
  { id: 'deepseek/deepseek-chat-v3-0324:free', label: 'DeepSeek V3（無料枠 :free）' },
  { id: 'meta-llama/llama-3.3-70b-instruct:free', label: 'Llama 3.3 70B Instruct（無料枠 :free）' },
  { id: 'google/gemma-3-27b-it:free', label: 'Gemma 3 27B（無料枠 :free）' },
  { id: 'qwen/qwen3-235b-a22b:free', label: 'Qwen 3 235B（無料枠 :free）' },
  { id: 'anthropic/claude-sonnet-4', label: 'Claude Sonnet 4（有料・高精度）' },
  { id: 'anthropic/claude-3.5-sonnet', label: 'Claude 3.5 Sonnet（有料・定番）' },
  { id: 'openai/gpt-4o-mini', label: 'GPT-4o mini（有料・高速低コスト）' },
  { id: 'openai/gpt-4o', label: 'GPT-4o（有料・汎用）' },
] as const;

export function getProviderLabel(provider: AiProvider): string {
  return provider === 'openrouter' ? 'OpenRouter' : 'Gemini';
}

export function getProviderFullLabel(provider: AiProvider): string {
  return provider === 'openrouter' ? 'OpenRouter' : 'Gemini（Google AI Studio）';
}

export function isStaticDemoMode(): boolean {
  return import.meta.env.VITE_STATIC_DEMO === 'true';
}

export class PinRequiredError extends Error {
  code: string;
  constructor(message: string, code = 'API_KEY_REQUIRED') {
    super(message);
    this.name = 'PinRequiredError';
    this.code = code;
  }
}

export function getSavedAiProvider(): AiProvider {
  try {
    const val = localStorage.getItem(AI_PROVIDER_STORAGE_KEY)?.trim();
    return val === 'openrouter' ? 'openrouter' : 'gemini';
  } catch {
    return 'gemini';
  }
}

export function saveAiProvider(provider: AiProvider): void {
  try {
    localStorage.setItem(AI_PROVIDER_STORAGE_KEY, provider);
  } catch {
    // Ignore storage quota errors
  }
}

export function getSavedGeminiApiKey(): string | null {
  try {
    const val = localStorage.getItem(GEMINI_API_KEY_STORAGE_KEY)?.trim();
    return val ? val : null;
  } catch {
    return null;
  }
}

export function saveGeminiApiKey(apiKey: string): void {
  try {
    const trimmed = apiKey.trim();
    if (trimmed) {
      localStorage.setItem(GEMINI_API_KEY_STORAGE_KEY, trimmed);
    } else {
      localStorage.removeItem(GEMINI_API_KEY_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function clearSavedGeminiApiKey(): void {
  try {
    localStorage.removeItem(GEMINI_API_KEY_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function getSavedGeminiModel(): string {
  try {
    const val = localStorage.getItem(GEMINI_MODEL_STORAGE_KEY)?.trim();
    return val || DEFAULT_GEMINI_MODEL;
  } catch {
    return DEFAULT_GEMINI_MODEL;
  }
}

export function saveGeminiModel(model: string): void {
  try {
    localStorage.setItem(GEMINI_MODEL_STORAGE_KEY, model.trim() || DEFAULT_GEMINI_MODEL);
  } catch {
    // Ignore storage errors
  }
}

export function getSavedOpenRouterApiKey(): string | null {
  try {
    const val = localStorage.getItem(OPENROUTER_API_KEY_STORAGE_KEY)?.trim();
    return val ? val : null;
  } catch {
    return null;
  }
}

export function saveOpenRouterApiKey(apiKey: string): void {
  try {
    const trimmed = apiKey.trim();
    if (trimmed) {
      localStorage.setItem(OPENROUTER_API_KEY_STORAGE_KEY, trimmed);
    } else {
      localStorage.removeItem(OPENROUTER_API_KEY_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function clearSavedOpenRouterApiKey(): void {
  try {
    localStorage.removeItem(OPENROUTER_API_KEY_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function getSavedOpenRouterModel(): string {
  try {
    const val = localStorage.getItem(OPENROUTER_MODEL_STORAGE_KEY)?.trim();
    return val || DEFAULT_OPENROUTER_MODEL;
  } catch {
    return DEFAULT_OPENROUTER_MODEL;
  }
}

export function saveOpenRouterModel(model: string): void {
  try {
    localStorage.setItem(OPENROUTER_MODEL_STORAGE_KEY, model.trim() || DEFAULT_OPENROUTER_MODEL);
  } catch {
    // Ignore storage errors
  }
}

export function getActiveModelForProvider(provider: AiProvider = getSavedAiProvider()): string {
  return provider === 'openrouter' ? getSavedOpenRouterModel() : getSavedGeminiModel();
}

export function getSavedAppPin(): string | null {
  try {
    const val = localStorage.getItem(APP_PIN_STORAGE_KEY)?.trim();
    return val ? val : null;
  } catch {
    return null;
  }
}

export function saveAppPin(pin: string): void {
  try {
    localStorage.setItem(APP_PIN_STORAGE_KEY, pin.trim());
  } catch {
    // Ignore storage quota errors
  }
}

export function clearSavedAppPin(): void {
  try {
    localStorage.removeItem(APP_PIN_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function hasAiCredential(providerOverride?: AiProvider): boolean {
  const provider = providerOverride ?? getSavedAiProvider();
  if (provider === 'openrouter') {
    return Boolean(getSavedOpenRouterApiKey());
  }
  return Boolean(getSavedGeminiApiKey() || (!isStaticDemoMode() && getSavedAppPin()));
}

export function hasGeminiCredential(): boolean {
  return hasAiCredential();
}

export async function verifyAppPin(pin: string): Promise<void> {
  const cleaned = pin.trim();
  const response = await fetch('/api/gemini/verify-pin', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-App-Pin': cleaned,
    },
    body: '{}',
  });
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    const msg =
      typeof data.error === 'string' ? data.error : 'PINコードが正しくありません。';
    throw new PinRequiredError(msg, typeof data.code === 'string' ? data.code : 'PIN_INVALID');
  }
  saveAppPin(cleaned);
}

export interface CachedBriefingEntry {
  text: string;
  savedAt: string;
  gearProfile: string;
  provider?: AiProvider;
  model?: string;
}

export interface AiGenerationResult {
  text: string;
  provider: AiProvider;
  model: string;
}

function makeBriefingKey(spotId: string, nightId: string): string {
  return `${spotId}__${nightId}`;
}

export function loadCachedBriefing(spotId: string, nightId: string): CachedBriefingEntry | null {
  try {
    const raw = localStorage.getItem(BRIEFING_CACHE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, CachedBriefingEntry>;
    const entry = map[makeBriefingKey(spotId, nightId)];
    if (entry && typeof entry.text === 'string' && entry.text.trim()) {
      return {
        text: entry.text,
        savedAt: typeof entry.savedAt === 'string' ? entry.savedAt : '',
        gearProfile: typeof entry.gearProfile === 'string' ? entry.gearProfile : '',
        provider: entry.provider === 'openrouter' ? 'openrouter' : 'gemini',
        model: typeof entry.model === 'string' && entry.model.trim() ? entry.model.trim() : undefined,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveCachedBriefing(
  spotId: string,
  nightId: string,
  text: string,
  gearProfile: string,
  meta?: { provider?: AiProvider; model?: string }
): CachedBriefingEntry {
  const entry: CachedBriefingEntry = {
    text,
    savedAt: new Date().toISOString(),
    gearProfile,
    provider: meta?.provider ?? 'gemini',
    model: meta?.model?.trim() || undefined,
  };
  try {
    const raw = localStorage.getItem(BRIEFING_CACHE_KEY);
    const map: Record<string, CachedBriefingEntry> = raw ? JSON.parse(raw) : {};
    map[makeBriefingKey(spotId, nightId)] = entry;
    const keys = Object.keys(map);
    if (keys.length > 40) {
      keys
        .sort((a, b) => (map[a].savedAt < map[b].savedAt ? -1 : 1))
        .slice(0, keys.length - 40)
        .forEach((k) => delete map[k]);
    }
    localStorage.setItem(BRIEFING_CACHE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
  return entry;
}

function stripThinkBlocks(raw: string): string {
  return raw
    .replace(/<think\b[^>]*>[\s\S]*?<\/think>/gi, '')
    .replace(/^\s*<think\b[^>]*>[\s\S]*$/gi, '')
    .trim();
}

function extractOpenRouterMessageText(content: unknown): string {
  if (typeof content === 'string') {
    return stripThinkBlocks(content);
  }
  if (Array.isArray(content)) {
    const joined = content
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && typeof part === 'object' && 'text' in part && typeof part.text === 'string') {
          return part.text;
        }
        return '';
      })
      .join('');
    return stripThinkBlocks(joined);
  }
  return '';
}

async function callGeminiDirect(params: {
  apiKey: string;
  model: string;
  systemInstruction: string;
  prompt: string;
}): Promise<AiGenerationResult> {
  const { apiKey, model, systemInstruction, prompt } = params;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const maxRetries = 2;
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemInstruction }],
          },
          contents: [
            {
              role: 'user',
              parts: [{ text: prompt }],
            },
          ],
        }),
        signal: controller.signal,
      });

      const data = (await response.json().catch(() => ({}))) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
        error?: { code?: number; message?: string; status?: string };
      };

      if (!response.ok) {
        const errMsg = data.error?.message || `HTTP ${response.status}`;
        if (
          response.status === 400 ||
          response.status === 401 ||
          response.status === 403 ||
          errMsg.includes('API_KEY_INVALID') ||
          errMsg.includes('API key not valid')
        ) {
          throw new PinRequiredError(
            `Gemini API キーが無効です。キーを再確認してください。（${errMsg}）`,
            'API_KEY_INVALID'
          );
        }
        if (response.status === 429) {
          const retryErr = new Error(
            'Gemini API の利用上限（レート制限 429）に達しました。10〜30秒ほどおいて再試行してください。'
          );
          if (attempt < maxRetries) {
            await new Promise((r) => setTimeout(r, 1500 * Math.pow(2, attempt)));
            lastError = retryErr;
            continue;
          }
          throw retryErr;
        }
        if (response.status >= 500 && attempt < maxRetries) {
          await new Promise((r) => setTimeout(r, 1500 * Math.pow(2, attempt)));
          lastError = new Error(`Gemini API サーバーエラー (HTTP ${response.status})`);
          continue;
        }
        throw new Error(`Gemini API エラー: ${errMsg}`);
      }

      const parts = data.candidates?.[0]?.content?.parts ?? [];
      const text = parts
        .map((p) => (typeof p.text === 'string' ? p.text : ''))
        .join('')
        .trim();

      if (!text) {
        throw new Error('Gemini API から空の応答が返されました。再試行してください。');
      }
      return { text, provider: 'gemini', model };
    } catch (err) {
      if (err instanceof PinRequiredError) {
        throw err;
      }
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new Error(
          '応答待ちがタイムアウトしました（110秒超過）。電波状況をご確認のうえ再試行してください。'
        );
      }
      if (err instanceof TypeError) {
        throw new Error(
          'ネットワーク接続エラーが発生しました。山間部の弱電波環境の場合は少し待ってから再試行してください。'
        );
      }
      lastError = err;
      if (attempt >= maxRetries) {
        throw err;
      }
    } finally {
      window.clearTimeout(timer);
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Gemini API の呼び出しに失敗しました。');
}

async function callOpenRouterDirect(params: {
  apiKey: string;
  model: string;
  systemInstruction: string;
  prompt: string;
}): Promise<AiGenerationResult> {
  const { apiKey, model, systemInstruction, prompt } = params;
  const maxRetries = 2;
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);
    try {
      const response = await fetch(OPENROUTER_ENDPOINT, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': typeof window !== 'undefined' ? window.location.origin : '',
          'X-Title': 'star-mist-log',
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemInstruction },
            { role: 'user', content: prompt },
          ],
        }),
        signal: controller.signal,
      });

      const data = (await response.json().catch(() => ({}))) as {
        model?: string;
        choices?: Array<{
          message?: { content?: unknown };
        }>;
        error?: {
          code?: number | string;
          message?: string;
          metadata?: { raw?: string };
        };
      };

      if (!response.ok) {
        const errMsg =
          data.error?.message ||
          data.error?.metadata?.raw ||
          `HTTP ${response.status}`;

        if (response.status === 401 || response.status === 403) {
          throw new PinRequiredError(
            `OpenRouter API キーが無効です。キーを再確認してください。（${errMsg}）`,
            'API_KEY_INVALID'
          );
        }
        if (response.status === 402) {
          throw new Error(
            `OpenRouter のクレジット残高が不足しています（402）。残高を確認するか、AI設定から「openrouter/free」などの :free 無料枠モデルを選択してください。（${errMsg}）`
          );
        }
        if (response.status === 404) {
          throw new Error(
            `指定された OpenRouter モデル「${model}」が見つからないか、現在利用できません（404）。AI設定から別のモデルを選択してください。（${errMsg}）`
          );
        }
        if (response.status === 429) {
          const retryErr = new Error(
            'OpenRouter API の利用上限（レート制限 429）に達しました。10〜30秒ほどおいて再試行するか、別モデルをお試しください。'
          );
          if (attempt < maxRetries) {
            await new Promise((r) => setTimeout(r, 1500 * Math.pow(2, attempt)));
            lastError = retryErr;
            continue;
          }
          throw retryErr;
        }
        if (response.status >= 500) {
          const serverErr = new Error(
            `OpenRouter API で一時的なサーバーエラーが発生しました（HTTP ${response.status}）。しばらく待ってから再試行してください。`
          );
          if (attempt < maxRetries) {
            await new Promise((r) => setTimeout(r, 1500 * Math.pow(2, attempt)));
            lastError = serverErr;
            continue;
          }
          throw serverErr;
        }
        throw new Error(`OpenRouter API エラー: ${errMsg}`);
      }

      const rawContent = data.choices?.[0]?.message?.content;
      const text = extractOpenRouterMessageText(rawContent);

      if (!text) {
        const emptyErr = new Error('OpenRouter API から空の応答が返されました。再試行してください。');
        if (attempt < maxRetries) {
          await new Promise((r) => setTimeout(r, 1500 * Math.pow(2, attempt)));
          lastError = emptyErr;
          continue;
        }
        throw emptyErr;
      }

      const resolvedModel =
        typeof data.model === 'string' && data.model.trim() ? data.model.trim() : model;
      return { text, provider: 'openrouter', model: resolvedModel };
    } catch (err) {
      if (err instanceof PinRequiredError) {
        throw err;
      }
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new Error(
          '応答待ちがタイムアウトしました（110秒超過）。電波状況をご確認のうえ再試行してください。'
        );
      }
      if (err instanceof TypeError) {
        throw new Error(
          'ネットワーク接続エラーが発生しました。山間部の弱電波環境の場合は少し待ってから再試行してください。'
        );
      }
      throw err;
    } finally {
      window.clearTimeout(timer);
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('OpenRouter API の呼び出しに失敗しました。');
}

async function fetchJsonWithTimeout(
  url: string,
  payload: unknown,
  pinOverride?: string
): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);
  const pin = (pinOverride ?? getSavedAppPin() ?? '').trim();

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(pin ? { 'X-App-Pin': pin } : {}),
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (response.status === 401) {
      clearSavedAppPin();
      const msg =
        typeof data.error === 'string'
          ? data.error
          : 'AI実行にはPINコードまたはご自身のAPIキー（Gemini / OpenRouter）が必要です。';
      throw new PinRequiredError(msg, typeof data.code === 'string' ? data.code : 'PIN_REQUIRED');
    }
    if (response.status === 404 || response.status === 405) {
      throw new PinRequiredError(
        '静的デモ環境のため、ご自身の API キー（Gemini / OpenRouter）を入力して実行してください。',
        'API_KEY_REQUIRED'
      );
    }
    if (!response.ok) {
      const msg =
        typeof data.error === 'string'
          ? data.error
          : `サーバーエラーが発生しました (HTTP ${response.status})`;
      throw new Error(msg);
    }
    return data;
  } catch (err) {
    if (err instanceof PinRequiredError) {
      throw err;
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(
        '応答待ちがタイムアウトしました（110秒超過）。電波状況をご確認のうえ再試行してください。'
      );
    }
    if (err instanceof TypeError) {
      throw new Error(
        'ネットワーク接続エラーが発生しました。山間部の弱電波環境の場合は少し待ってから再試行してください。'
      );
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function requestShootingBriefing(params: {
  spot: Spot;
  night: NightForecastSummary;
  gearProfile: string;
  providerOverride?: AiProvider;
  pinOverride?: string;
  apiKeyOverride?: string;
  modelOverride?: string;
}): Promise<AiGenerationResult> {
  const {
    spot,
    night,
    gearProfile,
    providerOverride,
    pinOverride,
    apiKeyOverride,
    modelOverride,
  } = params;

  const compactSummary = {
    nightId: night.nightId,
    eveningDate: night.eveningDateLabel,
    morningDate: night.morningDateLabel,
    elevationMeters: night.elevation,
    bestStarScore: night.bestStarScore,
    bestStarHour: night.bestStarHour,
    bestSeaOfCloudsScore: night.bestSeaOfCloudsScore,
    bestSeaOfCloudsHour: night.bestSeaOfCloudsHour,
    moonAge: night.moonAge,
    moonIlluminationPct: night.moonIllumination,
    moonrise: night.moonriseLabel,
    moonset: night.moonsetLabel,
    darkWindowHours: night.darkWindowHours,
    darkWindowRange: night.darkWindowRange,
    milkyWayCoreHours: night.milkyWayCoreHours,
    milkyWayIdealHours: night.milkyWayIdealHours,
    milkyWayRange: night.milkyWayRange,
    milkyWayPeakTime: night.milkyWayPeakTime,
    milkyWayPeakAlt: night.milkyWayPeakAlt,
    milkyWayPeakAz: night.milkyWayPeakAz,
    milkyWayPeakCompass: night.milkyWayPeakCompass,
    milkyWaySeasonSummary: night.milkyWaySeasonSummary,
    maxDewLevel: night.maxDewLevel,
    heaterRecommendedHours: night.heaterRecommendedHours,
    heaterEstimatedWh: night.heaterEstimatedWh,
    minTempC: night.minTemp,
    maxWindSpeedMs: night.maxWindSpeed,
  };

  const compactHours = night.hours.map((h) => ({
    time: h.displayHour,
    tempC: h.temp,
    rhPct: h.humidity,
    dewPointC: h.dewPoint,
    deltaTdC: h.dewAlert.deltaTd,
    precipMm: h.precipitation,
    cloudTotalPct: h.cloudTotal,
    cloudLowPct: h.cloudLow,
    cloudMidPct: h.cloudMid,
    cloudHighPct: h.cloudHigh,
    windMs: h.windSpeed,
    windDir: h.windDirLabel,
    temp925hPa: h.temp925,
    temp850hPa: h.temp850,
    basinRhPct: h.basinHumidity,
    basinDeltaTdC: h.basinDeltaTd,
    sunAlt: h.sunAltitude,
    moonAlt: h.moonAltitude,
    isDarkWindow: h.isDarkWindow,
    galacticAlt: h.galacticAltitude,
    galacticAz: h.galacticAzimuth,
    galacticCompass: h.galacticCompass,
    composition: h.compositionLabel,
    starScore: h.starScore,
    seaOfCloudsScore: h.seaOfCloudsScore,
    seaOfCloudsFactors: h.seaOfCloudsFactors,
    dewAlert: h.dewAlert.detail,
    windAlert: h.windAlert.detail,
    coldAlert: h.coldAlert.detail,
  }));

  const spotPayload = {
    name: spot.name,
    region: spot.region,
    category: spot.category === 'local' ? '関東・山間部スポット' : '全国ベンチマーク',
    accessTime: spot.accessTime,
    lat: spot.lat,
    lon: spot.lon,
    elevationMeters: night.elevation,
    hasBasinCoordinate: Boolean(spot.basinLat && spot.basinLon),
    basinLabel: spot.basinLabel || null,
    memo: spot.memo,
  };

  // Explicit PIN override uses self-hosted server proxy (backward compatibility)
  if (pinOverride) {
    const data = await fetchJsonWithTimeout(
      '/api/gemini/briefing',
      {
        spot: spotPayload,
        nightSummary: compactSummary,
        hourlyData: compactHours,
        gearProfile,
      },
      pinOverride
    );
    const text = String(data.briefing || '');
    if (!text.trim()) {
      throw new Error('ブリーフィングの生成結果が空でした。再試行してください。');
    }
    return {
      text,
      provider: 'gemini',
      model: typeof data.model === 'string' && data.model.trim() ? data.model.trim() : DEFAULT_GEMINI_MODEL,
    };
  }

  const provider = providerOverride ?? getSavedAiProvider();

  if (provider === 'openrouter') {
    const openRouterKey = (apiKeyOverride ?? getSavedOpenRouterApiKey() ?? '').trim();
    if (!openRouterKey) {
      throw new PinRequiredError(
        'AI ブリーフィングを利用するには、ご自身の OpenRouter API キーを入力してください。',
        'API_KEY_REQUIRED'
      );
    }
    const { systemInstruction, prompt } = buildBriefingPrompts({
      spot: spotPayload,
      nightSummary: compactSummary,
      hourlyData: compactHours,
      gearProfile,
    });
    const model = (modelOverride ?? getSavedOpenRouterModel()).trim() || DEFAULT_OPENROUTER_MODEL;
    return callOpenRouterDirect({
      apiKey: openRouterKey,
      model,
      systemInstruction,
      prompt,
    });
  }

  const userApiKey = (apiKeyOverride ?? getSavedGeminiApiKey() ?? '').trim();
  if (userApiKey) {
    const { systemInstruction, prompt } = buildBriefingPrompts({
      spot: spotPayload,
      nightSummary: compactSummary,
      hourlyData: compactHours,
      gearProfile,
    });
    const model = (modelOverride ?? getSavedGeminiModel()).trim() || DEFAULT_GEMINI_MODEL;
    return callGeminiDirect({
      apiKey: userApiKey,
      model,
      systemInstruction,
      prompt,
    });
  }

  if (isStaticDemoMode()) {
    throw new PinRequiredError(
      'AI ブリーフィングを利用するには、ご自身の API キー（Gemini または OpenRouter）を入力してください。',
      'API_KEY_REQUIRED'
    );
  }

  const data = await fetchJsonWithTimeout(
    '/api/gemini/briefing',
    {
      spot: spotPayload,
      nightSummary: compactSummary,
      hourlyData: compactHours,
      gearProfile,
    },
    pinOverride
  );

  const text = String(data.briefing || '');
  if (!text.trim()) {
    throw new Error('ブリーフィングの生成結果が空でした。再試行してください。');
  }
  return {
    text,
    provider: 'gemini',
    model: typeof data.model === 'string' && data.model.trim() ? data.model.trim() : DEFAULT_GEMINI_MODEL,
  };
}

export async function requestWeekendComparisonReport(params: {
  groupLabel: string;
  rows: WeekendComparisonRow[];
  gearProfile: string;
  providerOverride?: AiProvider;
  pinOverride?: string;
  apiKeyOverride?: string;
  modelOverride?: string;
}): Promise<AiGenerationResult> {
  const {
    groupLabel,
    rows,
    gearProfile,
    providerOverride,
    pinOverride,
    apiKeyOverride,
    modelOverride,
  } = params;

  const validRows = rows.filter((r) => !r.error);
  const weekendDates = validRows[0]
    ? {
        friday: validRows[0].fridayNight?.eveningDateLabel ?? null,
        saturday: validRows[0].saturdayNight?.eveningDateLabel ?? null,
      }
    : {};

  const candidates = validRows.map((r) => ({
    spotName: r.spot.name,
    region: r.spot.region,
    category: r.spot.category === 'local' ? '関東・山間部スポット' : '全国ベンチマーク',
    accessTime: r.spot.accessTime,
    elevationMeters: r.elevation,
    memo: r.spot.memo,
    fridayNight: r.fridayNight
      ? {
          date: r.fridayNight.eveningDateLabel,
          starScore: r.fridayNight.bestStarScore,
          starPeakHour: r.fridayNight.bestStarHour,
          seaOfCloudsScore: r.fridayNight.bestSeaOfCloudsScore,
          seaOfCloudsPeakHour: r.fridayNight.bestSeaOfCloudsHour,
          darkWindowRange: r.fridayNight.darkWindowRange,
          milkyWayIdealHours: r.fridayNight.milkyWayIdealHours,
          milkyWaySeasonSummary: r.fridayNight.milkyWaySeasonSummary,
          heaterWh: r.fridayNight.heaterEstimatedWh,
          minTempC: r.fridayNight.minTemp,
          maxWindMs: r.fridayNight.maxWindSpeed,
          maxDewLevel: r.fridayNight.maxDewLevel,
        }
      : null,
    saturdayNight: r.saturdayNight
      ? {
          date: r.saturdayNight.eveningDateLabel,
          starScore: r.saturdayNight.bestStarScore,
          starPeakHour: r.saturdayNight.bestStarHour,
          seaOfCloudsScore: r.saturdayNight.bestSeaOfCloudsScore,
          seaOfCloudsPeakHour: r.saturdayNight.bestSeaOfCloudsHour,
          darkWindowRange: r.saturdayNight.darkWindowRange,
          milkyWayIdealHours: r.saturdayNight.milkyWayIdealHours,
          milkyWaySeasonSummary: r.saturdayNight.milkyWaySeasonSummary,
          heaterWh: r.saturdayNight.heaterEstimatedWh,
          minTempC: r.saturdayNight.minTemp,
          maxWindMs: r.saturdayNight.maxWindSpeed,
          maxDewLevel: r.saturdayNight.maxDewLevel,
        }
      : null,
  }));

  if (pinOverride) {
    const data = await fetchJsonWithTimeout(
      '/api/gemini/weekend-compare',
      {
        groupLabel,
        weekendDates,
        candidates,
        gearProfile,
      },
      pinOverride
    );
    const text = String(data.report || '');
    if (!text.trim()) {
      throw new Error('週末横断比較の生成結果が空でした。再試行してください。');
    }
    return {
      text,
      provider: 'gemini',
      model: typeof data.model === 'string' && data.model.trim() ? data.model.trim() : DEFAULT_GEMINI_MODEL,
    };
  }

  const provider = providerOverride ?? getSavedAiProvider();

  if (provider === 'openrouter') {
    const openRouterKey = (apiKeyOverride ?? getSavedOpenRouterApiKey() ?? '').trim();
    if (!openRouterKey) {
      throw new PinRequiredError(
        'AI 横断レコメンドを利用するには、ご自身の OpenRouter API キーを入力してください。',
        'API_KEY_REQUIRED'
      );
    }
    const { systemInstruction, prompt } = buildWeekendComparePrompts({
      groupLabel,
      weekendDates,
      candidates,
      gearProfile,
    });
    const model = (modelOverride ?? getSavedOpenRouterModel()).trim() || DEFAULT_OPENROUTER_MODEL;
    return callOpenRouterDirect({
      apiKey: openRouterKey,
      model,
      systemInstruction,
      prompt,
    });
  }

  const userApiKey = (apiKeyOverride ?? getSavedGeminiApiKey() ?? '').trim();
  if (userApiKey) {
    const { systemInstruction, prompt } = buildWeekendComparePrompts({
      groupLabel,
      weekendDates,
      candidates,
      gearProfile,
    });
    const model = (modelOverride ?? getSavedGeminiModel()).trim() || DEFAULT_GEMINI_MODEL;
    return callGeminiDirect({
      apiKey: userApiKey,
      model,
      systemInstruction,
      prompt,
    });
  }

  if (isStaticDemoMode()) {
    throw new PinRequiredError(
      'AI 横断レコメンドを利用するには、ご自身の API キー（Gemini または OpenRouter）を入力してください。',
      'API_KEY_REQUIRED'
    );
  }

  const data = await fetchJsonWithTimeout(
    '/api/gemini/weekend-compare',
    {
      groupLabel,
      weekendDates,
      candidates,
      gearProfile,
    },
    pinOverride
  );

  const text = String(data.report || '');
  if (!text.trim()) {
    throw new Error('週末横断比較の生成結果が空でした。再試行してください。');
  }
  return {
    text,
    provider: 'gemini',
    model: typeof data.model === 'string' && data.model.trim() ? data.model.trim() : DEFAULT_GEMINI_MODEL,
  };
}
