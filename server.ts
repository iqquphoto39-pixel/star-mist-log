import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  buildBriefingPrompts,
  buildWeekendComparePrompts,
  DEFAULT_GEMINI_MODEL,
} from './src/lib/geminiPrompts.js';

export { DEFAULT_GEMINI_MODEL };

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const REQUEST_TIMEOUT_MS = 120_000; // 120s timeout for long-form Japanese field briefings
export const PIN_RATE_WINDOW_MS = 15 * 60 * 1000;
export const PIN_MAX_FAILURES = 15;

export function getGeminiModelName(env: NodeJS.ProcessEnv = process.env): string {
  const configured = env.GEMINI_MODEL?.trim();
  return configured && configured.length > 0 ? configured : DEFAULT_GEMINI_MODEL;
}

export function hasServerGeminiKey(env: NodeJS.ProcessEnv = process.env): boolean {
  const apiKey = env.GEMINI_API_KEY?.trim();
  return Boolean(apiKey && apiKey.length > 0);
}

export function getConfiguredPin(env: NodeJS.ProcessEnv = process.env): string | null {
  const configured = env.APP_PIN?.trim();
  return configured && configured.length > 0 ? configured : null;
}

export function timingSafePinEquals(provided: string, expected: string): boolean {
  const providedHash = crypto.createHash('sha256').update(provided).digest();
  const expectedHash = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(providedHash, expectedHash);
}

function getClientIp(req: Request): string {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

export interface PinGuardOptions {
  env?: NodeJS.ProcessEnv;
  maxFailures?: number;
  rateWindowMs?: number;
  now?: () => number;
}

export function createRequireAppPin(options: PinGuardOptions = {}) {
  const env = options.env ?? process.env;
  const maxFailures = options.maxFailures ?? PIN_MAX_FAILURES;
  const rateWindowMs = options.rateWindowMs ?? PIN_RATE_WINDOW_MS;
  const nowFn = options.now ?? (() => Date.now());
  const failedPinAttempts = new Map<string, { count: number; resetAt: number }>();

  return function requireAppPin(req: Request, res: Response, next: NextFunction): void {
    // Only require server-side PIN when a server-side GEMINI_API_KEY is configured.
    // When no server key is set, allow requests through so the route returns the BYOK guidance.
    if (!hasServerGeminiKey(env)) {
      next();
      return;
    }

    const expectedPin = getConfiguredPin(env);
    if (!expectedPin) {
      res.status(503).json({
        error:
          'サーバー側に GEMINI_API_KEY が設定されていますが APP_PIN が未設定のため、サーバー経由の Gemini AI 機能は無効化されています。.env に APP_PIN を設定するか、画面からご自身の API キー（BYOK）をご利用ください。',
        code: 'PIN_NOT_CONFIGURED',
      });
      return;
    }

    const ip = getClientIp(req);
    const now = nowFn();
    const record = failedPinAttempts.get(ip);

    if (record && now < record.resetAt && record.count >= maxFailures) {
      res.status(429).json({
        error: 'PINの入力ミスが上限に達しました。しばらく時間をおいてから再度お試しください。',
        code: 'PIN_RATE_LIMITED',
      });
      return;
    }

    const provided = String(req.headers['x-app-pin'] ?? '').trim();
    if (!provided) {
      res.status(401).json({
        error: 'Gemini実行にはPINコードが必要です。',
        code: 'PIN_REQUIRED',
      });
      return;
    }

    if (!timingSafePinEquals(provided, expectedPin)) {
      if (!record || now >= record.resetAt) {
        failedPinAttempts.set(ip, { count: 1, resetAt: now + rateWindowMs });
      } else {
        record.count += 1;
      }
      res.status(401).json({
        error: 'PINコードが正しくありません。',
        code: 'PIN_INVALID',
      });
      return;
    }

    if (record) {
      failedPinAttempts.delete(ip);
    }
    next();
  };
}

function getGeminiClient(env: NodeJS.ProcessEnv = process.env): GoogleGenAI {
  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'サーバー側に GEMINI_API_KEY が設定されていません。.env または環境変数を確認するか、画面からご自身の API キーを入力してください。'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: 100_000,
    },
  });
}

function isRetryableError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return (
    msg.includes('429') ||
    msg.includes('503') ||
    msg.includes('500') ||
    msg.includes('502') ||
    msg.includes('504') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('DEADLINE_EXCEEDED') ||
    msg.includes('ETIMEDOUT') ||
    msg.includes('ECONNRESET') ||
    msg.includes('fetch failed') ||
    msg.includes('timeout') ||
    msg.includes('空の応答')
  );
}

async function generateWithRetry(
  prompt: string,
  systemInstruction: string,
  env: NodeJS.ProcessEnv = process.env
): Promise<string> {
  const ai = getGeminiClient(env);
  const modelName = getGeminiModelName(env);
  let lastError: unknown;
  const maxRetries = 2; // Initial attempt + up to 2 exponential backoff retries

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: modelName,
        contents: prompt,
        config: {
          systemInstruction,
        },
      });
      const text = response.text?.trim();
      if (!text) {
        throw new Error('Gemini API から空の応答が返されました。');
      }
      return text;
    } catch (error) {
      lastError = error;
      if (attempt < maxRetries && isRetryableError(error)) {
        const delayMs = 1500 * Math.pow(2, attempt); // 1.5s -> 3.0s exponential backoff
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }
      break;
    }
  }
  throw lastError;
}

function formatApiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  if (
    raw.includes('PERMISSION_DENIED') ||
    raw.includes('API_KEY_INVALID') ||
    raw.includes('403') ||
    raw.includes('400')
  ) {
    return {
      status: 400,
      message: `Gemini API 認証エラーが発生しました。GEMINI_API_KEY を確認してください。（詳細: ${raw}）`,
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message:
        'Gemini API の利用上限（レート制限 429）に達しました。10〜30秒ほどおいて再試行ボタンを押してください。',
    };
  }
  if (raw.includes('503') || raw.includes('UNAVAILABLE')) {
    return {
      status: 503,
      message:
        'Gemini API サーバーが一時的に混雑しています（503）。数秒後に再試行ボタンを押してください。',
    };
  }
  if (raw.includes('timeout') || raw.includes('DEADLINE_EXCEEDED') || raw.includes('ETIMEDOUT')) {
    return {
      status: 504,
      message:
        'Gemini API の応答がタイムアウトしました。通信環境を確認のうえ再試行してください。',
    };
  }
  return {
    status: 500,
    message: raw || 'Gemini API の呼び出しに失敗しました。再試行してください。',
  };
}

export interface CreateApiAppOptions {
  env?: NodeJS.ProcessEnv;
  generateText?: (prompt: string, systemInstruction: string) => Promise<string>;
  maxPinFailures?: number;
  pinRateWindowMs?: number;
  now?: () => number;
}

export function createApiApp(options: CreateApiAppOptions = {}): express.Express {
  const env = options.env ?? process.env;
  const generateText =
    options.generateText ??
    ((prompt: string, systemInstruction: string) =>
      generateWithRetry(prompt, systemInstruction, env));
  const requireAppPin = createRequireAppPin({
    env,
    maxFailures: options.maxPinFailures,
    rateWindowMs: options.pinRateWindowMs,
    now: options.now,
  });

  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/gemini/status', (_req: Request, res: Response) => {
    const serverConfigured = hasServerGeminiKey(env);
    res.json({
      serverConfigured,
      pinRequired: serverConfigured,
      pinConfigured: Boolean(getConfiguredPin(env)),
      model: getGeminiModelName(env),
    });
  });

  // Ensure generous timeout + fail-closed server-side PIN verification when GEMINI_API_KEY is configured
  app.use(
    '/api/gemini',
    (req: Request, res: Response, next: NextFunction) => {
      req.setTimeout(REQUEST_TIMEOUT_MS);
      res.setTimeout(REQUEST_TIMEOUT_MS);
      next();
    },
    requireAppPin
  );

  app.post('/api/gemini/verify-pin', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/gemini/briefing', async (req: Request, res: Response) => {
    try {
      const { spot, nightSummary, hourlyData, gearProfile } = req.body ?? {};
      if (!spot || !nightSummary || !Array.isArray(hourlyData)) {
        res
          .status(400)
          .json({ error: 'スポット情報および夜間気象・天文データが不足しています。' });
        return;
      }

      const { systemInstruction, prompt } = buildBriefingPrompts({
        spot,
        nightSummary,
        hourlyData,
        gearProfile: typeof gearProfile === 'string' ? gearProfile : '',
      });

      const briefing = await generateText(prompt, systemInstruction);
      res.json({ briefing });
    } catch (error) {
      const formatted = formatApiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/gemini/weekend-compare', async (req: Request, res: Response) => {
    try {
      const { groupLabel, weekendDates, candidates, gearProfile } = req.body ?? {};
      if (!Array.isArray(candidates) || candidates.length === 0) {
        res.status(400).json({ error: '比較対象のスポットデータが不足しています。' });
        return;
      }

      const { systemInstruction, prompt } = buildWeekendComparePrompts({
        groupLabel: typeof groupLabel === 'string' ? groupLabel : '選択グループ',
        weekendDates: weekendDates ?? {},
        candidates,
        gearProfile: typeof gearProfile === 'string' ? gearProfile : '',
      });

      const report = await generateText(prompt, systemInstruction);
      res.json({ report });
    } catch (error) {
      const formatted = formatApiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  return app;
}

async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  const app = createApiApp();

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`星霧観測ログ server listening on http://0.0.0.0:${port}`);
  });
  server.requestTimeout = REQUEST_TIMEOUT_MS;
  server.headersTimeout = REQUEST_TIMEOUT_MS + 5000;
  server.keepAliveTimeout = REQUEST_TIMEOUT_MS;
}

const resolvedArgv = typeof process.argv[1] === 'string' ? path.resolve(process.argv[1]) : '';
const resolvedFilename = path.resolve(__filename);
const isMainModule =
  resolvedArgv.length > 0 &&
  (process.platform === 'win32'
    ? resolvedArgv.toLowerCase() === resolvedFilename.toLowerCase()
    : resolvedArgv === resolvedFilename);

if (isMainModule) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
