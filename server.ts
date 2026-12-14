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

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
const REQUEST_TIMEOUT_MS = 120_000; // 120s timeout for long-form Japanese field briefings

// Simple in-memory rate limiter for failed PIN attempts per client IP
const PIN_RATE_WINDOW_MS = 15 * 60 * 1000;
const PIN_MAX_FAILURES = 15;
const failedPinAttempts = new Map<string, { count: number; resetAt: number }>();

function getConfiguredPin(): string | null {
  const configured = process.env.APP_PIN?.trim();
  return configured && configured.length > 0 ? configured : null;
}

function timingSafePinEquals(provided: string, expected: string): boolean {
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

function requireAppPinIfConfigured(req: Request, res: Response, next: NextFunction): void {
  const expectedPin = getConfiguredPin();
  if (!expectedPin) {
    next();
    return;
  }

  const ip = getClientIp(req);
  const now = Date.now();
  const record = failedPinAttempts.get(ip);

  if (record && now < record.resetAt && record.count >= PIN_MAX_FAILURES) {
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
      failedPinAttempts.set(ip, { count: 1, resetAt: now + PIN_RATE_WINDOW_MS });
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
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('サーバー側に GEMINI_API_KEY が設定されていません。.env または環境変数を確認するか、画面からご自身の API キーを入力してください。');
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

async function generateWithRetry(prompt: string, systemInstruction: string): Promise<string> {
  const ai = getGeminiClient();
  let lastError: unknown;
  const maxRetries = 2; // Initial attempt + up to 2 exponential backoff retries

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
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
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('403') || raw.includes('400')) {
    return {
      status: 400,
      message: `Gemini API 認証エラーが発生しました。GEMINI_API_KEY を確認してください。（詳細: ${raw}）`,
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Gemini API の利用上限（レート制限 429）に達しました。10〜30秒ほどおいて再試行ボタンを押してください。',
    };
  }
  if (raw.includes('503') || raw.includes('UNAVAILABLE')) {
    return {
      status: 503,
      message: 'Gemini API サーバーが一時的に混雑しています（503）。数秒後に再試行ボタンを押してください。',
    };
  }
  if (raw.includes('timeout') || raw.includes('DEADLINE_EXCEEDED') || raw.includes('ETIMEDOUT')) {
    return {
      status: 504,
      message: 'Gemini API の応答がタイムアウトしました。通信環境を確認のうえ再試行してください。',
    };
  }
  return {
    status: 500,
    message: raw || 'Gemini API の呼び出しに失敗しました。再試行してください。',
  };
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/gemini/status', (_req: Request, res: Response) => {
    res.json({
      serverConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      pinRequired: Boolean(getConfiguredPin()),
      model: MODEL_NAME,
    });
  });

  // Ensure generous timeout + optional server-side PIN verification on Gemini API routes
  app.use('/api/gemini', (req: Request, res: Response, next) => {
    req.setTimeout(REQUEST_TIMEOUT_MS);
    res.setTimeout(REQUEST_TIMEOUT_MS);
    next();
  }, requireAppPinIfConfigured);

  app.post('/api/gemini/verify-pin', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/gemini/briefing', async (req: Request, res: Response) => {
    try {
      const { spot, nightSummary, hourlyData, gearProfile } = req.body ?? {};
      if (!spot || !nightSummary || !Array.isArray(hourlyData)) {
        res.status(400).json({ error: 'スポット情報および夜間気象・天文データが不足しています。' });
        return;
      }

      const { systemInstruction, prompt } = buildBriefingPrompts({
        spot,
        nightSummary,
        hourlyData,
        gearProfile: typeof gearProfile === 'string' ? gearProfile : '',
      });

      const briefing = await generateWithRetry(prompt, systemInstruction);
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

      const report = await generateWithRetry(prompt, systemInstruction);
      res.json({ report });
    } catch (error) {
      const formatted = formatApiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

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

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`星霧観測ログ server listening on http://0.0.0.0:${PORT}`);
  });
  server.requestTimeout = REQUEST_TIMEOUT_MS;
  server.headersTimeout = REQUEST_TIMEOUT_MS + 5000;
  server.keepAliveTimeout = REQUEST_TIMEOUT_MS;
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
