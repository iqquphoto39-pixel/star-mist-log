import http from 'http';
import type { AddressInfo } from 'net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createApiApp,
  DEFAULT_GEMINI_MODEL,
  getConfiguredPin,
  getGeminiModelName,
  hasServerGeminiKey,
} from '../server';

interface TestServerHandle {
  baseUrl: string;
  close: () => Promise<void>;
}

async function startTestServer(
  app: ReturnType<typeof createApiApp>
): Promise<TestServerHandle> {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

const DUMMY_SERVER_VALUE = 'placeholder-' + 'not-real'; // pragma: allowlist secret
describe('server PIN protection, BYOK fallback, and model configuration', () => {
  const handles: TestServerHandle[] = [];

  afterEach(async () => {
    while (handles.length > 0) {
      const h = handles.pop()!;
      await h.close();
    }
  });

  it('has no hardcoded default PIN and returns null when APP_PIN is unset or blank', () => {
    expect(getConfiguredPin({})).toBeNull();
    expect(getConfiguredPin({ APP_PIN: '' })).toBeNull();
    expect(getConfiguredPin({ APP_PIN: '   ' })).toBeNull();
    expect(getConfiguredPin({ APP_PIN: '9999' })).toBe('9999');
  });

  it('detects whether a server-side GEMINI_API_KEY is configured', () => {
    expect(hasServerGeminiKey({})).toBe(false);
    expect(hasServerGeminiKey({ GEMINI_API_KEY: '   ' })).toBe(false);
    expect(hasServerGeminiKey({ GEMINI_API_KEY: DUMMY_SERVER_VALUE })).toBe(true);
  });

  it('resolves GEMINI_MODEL from environment variable with official default fallback', () => {
    expect(getGeminiModelName({})).toBe(DEFAULT_GEMINI_MODEL);
    expect(getGeminiModelName({ GEMINI_MODEL: '  ' })).toBe(DEFAULT_GEMINI_MODEL);
    expect(getGeminiModelName({ GEMINI_MODEL: 'gemini-2.5-pro' })).toBe('gemini-2.5-pro');
  });

  it('fails closed (HTTP 503) on /api/gemini/* when GEMINI_API_KEY is set without APP_PIN', async () => {
    const fakeGenerate = vi.fn().mockResolvedValue('mocked');
    const app = createApiApp({
      env: { GEMINI_API_KEY: DUMMY_SERVER_VALUE },
      generateText: fakeGenerate,
    });
    const srv = await startTestServer(app);
    handles.push(srv);

    const statusRes = await fetch(`${srv.baseUrl}/api/gemini/status`);
    expect(statusRes.status).toBe(200);
    expect(await statusRes.json()).toMatchObject({
      serverConfigured: true,
      pinRequired: true,
      pinConfigured: false,
    });

    const verifyRes = await fetch(`${srv.baseUrl}/api/gemini/verify-pin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-App-Pin': '0000' },
      body: '{}',
    });
    expect(verifyRes.status).toBe(503);
    const verifyJson = (await verifyRes.json()) as { code?: string; error?: string };
    expect(verifyJson.code).toBe('PIN_NOT_CONFIGURED');
    expect(verifyJson.error).toContain('APP_PIN');

    const briefingRes = await fetch(`${srv.baseUrl}/api/gemini/briefing`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-App-Pin': '0000' },
      body: JSON.stringify({ spot: {}, nightSummary: {}, hourlyData: [] }),
    });
    expect(briefingRes.status).toBe(503);
    expect(fakeGenerate).not.toHaveBeenCalled();

    const compareRes = await fetch(`${srv.baseUrl}/api/gemini/weekend-compare`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-App-Pin': '0000' },
      body: JSON.stringify({ candidates: [{ spotName: '美星天文台' }] }),
    });
    expect(compareRes.status).toBe(503);
    expect(fakeGenerate).not.toHaveBeenCalled();
  });

  it('rejects missing or wrong PIN with 401 and accepts matching PIN when GEMINI_API_KEY and APP_PIN are set', async () => {
    const fakeGenerate = vi.fn().mockResolvedValue('## 1. モック結果');
    const app = createApiApp({
      env: { GEMINI_API_KEY: DUMMY_SERVER_VALUE, APP_PIN: '7391' },
      generateText: fakeGenerate,
    });
    const srv = await startTestServer(app);
    handles.push(srv);

    // Missing PIN header
    const missingRes = await fetch(`${srv.baseUrl}/api/gemini/verify-pin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    expect(missingRes.status).toBe(401);
    expect(((await missingRes.json()) as { code?: string }).code).toBe('PIN_REQUIRED');

    // Wrong PIN
    const wrongRes = await fetch(`${srv.baseUrl}/api/gemini/briefing`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-App-Pin': '1234' },
      body: JSON.stringify({ spot: { name: 'test' }, nightSummary: {}, hourlyData: [] }),
    });
    expect(wrongRes.status).toBe(401);
    expect(((await wrongRes.json()) as { code?: string }).code).toBe('PIN_INVALID');
    expect(fakeGenerate).not.toHaveBeenCalled();

    // Valid PIN
    const okVerify = await fetch(`${srv.baseUrl}/api/gemini/verify-pin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-App-Pin': '7391' },
      body: '{}',
    });
    expect(okVerify.status).toBe(200);
    expect(await okVerify.json()).toEqual({ ok: true });

    // Valid PIN calling mocked briefing route (never touches live Gemini API)
    const okBriefing = await fetch(`${srv.baseUrl}/api/gemini/briefing`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-App-Pin': '7391' },
      body: JSON.stringify({
        spot: { name: '美星天文台' },
        nightSummary: { bestStarScore: 95 },
        hourlyData: [],
      }),
    });
    expect(okBriefing.status).toBe(200);
    expect(await okBriefing.json()).toEqual({ briefing: '## 1. モック結果' });
    expect(fakeGenerate).toHaveBeenCalledTimes(1);
  });

  it('rate-limits repeated invalid PIN attempts with HTTP 429', async () => {
    const app = createApiApp({
      env: { GEMINI_API_KEY: DUMMY_SERVER_VALUE, APP_PIN: '7391' },
      maxPinFailures: 3,
      pinRateWindowMs: 60_000,
    });
    const srv = await startTestServer(app);
    handles.push(srv);

    for (let i = 0; i < 3; i++) {
      const res = await fetch(`${srv.baseUrl}/api/gemini/verify-pin`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-App-Pin': '0000',
          'X-Forwarded-For': '203.0.113.10',
        },
        body: '{}',
      });
      expect(res.status).toBe(401);
    }

    // 4th request from same IP should be blocked with 429 even if PIN is valid
    const blockedRes = await fetch(`${srv.baseUrl}/api/gemini/verify-pin`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-App-Pin': '7391',
        'X-Forwarded-For': '203.0.113.10',
      },
      body: '{}',
    });
    expect(blockedRes.status).toBe(429);
    expect(((await blockedRes.json()) as { code?: string }).code).toBe('PIN_RATE_LIMITED');
  });

  it('passes through PIN guard when GEMINI_API_KEY is unset and returns BYOK guidance', async () => {
    const app = createApiApp({
      env: {},
    });
    const srv = await startTestServer(app);
    handles.push(srv);

    const statusRes = await fetch(`${srv.baseUrl}/api/gemini/status`);
    expect(statusRes.status).toBe(200);
    expect(await statusRes.json()).toMatchObject({
      serverConfigured: false,
      pinRequired: false,
    });

    const briefingRes = await fetch(`${srv.baseUrl}/api/gemini/briefing`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        spot: { name: '美星天文台' },
        nightSummary: { bestStarScore: 95 },
        hourlyData: [],
      }),
    });
    expect(briefingRes.status).toBe(500);
    const body = (await briefingRes.json()) as { error?: string };
    expect(body.error).toContain('GEMINI_API_KEY');
    expect(body.error).toContain('ご自身の API キー');
  });
});
