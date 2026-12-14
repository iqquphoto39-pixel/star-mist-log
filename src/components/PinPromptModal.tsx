import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, KeyRound, Lock, RefreshCw, Trash2, X } from 'lucide-react';
import {
  AVAILABLE_GEMINI_MODELS,
  AVAILABLE_OPENROUTER_MODELS,
  clearSavedGeminiApiKey,
  clearSavedOpenRouterApiKey,
  DEFAULT_OPENROUTER_MODEL,
  getSavedAiProvider,
  getSavedGeminiApiKey,
  getSavedGeminiModel,
  getSavedOpenRouterApiKey,
  getSavedOpenRouterModel,
  isStaticDemoMode,
  saveAiProvider,
  saveGeminiApiKey,
  saveGeminiModel,
  saveOpenRouterApiKey,
  saveOpenRouterModel,
  verifyAppPin,
  type AiProvider,
} from '../lib/geminiClient';

export interface AiAuthVerifiedResult {
  provider?: AiProvider;
  apiKey?: string;
  model?: string;
  pin?: string;
}

interface PinPromptModalProps {
  open: boolean;
  actionLabel: string;
  modeIntent?: 'execute' | 'settings';
  initialMessage?: string | null;
  onClose: () => void;
  onVerified: (result: AiAuthVerifiedResult) => void;
  onSettingsSaved?: () => void;
}

const CUSTOM_MODEL_OPTION = '__custom__';

function isPresetOpenRouterModel(modelId: string): boolean {
  return AVAILABLE_OPENROUTER_MODELS.some((m) => m.id === modelId);
}

export const PinPromptModal: React.FC<PinPromptModalProps> = ({
  open,
  actionLabel,
  modeIntent = 'execute',
  initialMessage,
  onClose,
  onVerified,
  onSettingsSaved,
}) => {
  const staticMode = isStaticDemoMode();
  const [mode, setMode] = useState<'byok' | 'pin'>('byok');
  const [provider, setProvider] = useState<AiProvider>(() => getSavedAiProvider());

  // Independent draft states per provider so toggling never loses the other key/model
  const [geminiKey, setGeminiKey] = useState('');
  const [geminiModel, setGeminiModel] = useState(() => getSavedGeminiModel());
  const [openRouterKey, setOpenRouterKey] = useState('');
  const [openRouterModel, setOpenRouterModel] = useState(() => getSavedOpenRouterModel());

  const [hasSavedGeminiKey, setHasSavedGeminiKey] = useState(false);
  const [hasSavedOpenRouterKey, setHasSavedOpenRouterKey] = useState(false);

  const [pin, setPin] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      const savedProvider = getSavedAiProvider();
      const savedGKey = getSavedGeminiApiKey() ?? '';
      const savedOrKey = getSavedOpenRouterApiKey() ?? '';
      setProvider(savedProvider);
      setGeminiKey(savedGKey);
      setGeminiModel(getSavedGeminiModel());
      setOpenRouterKey(savedOrKey);
      setOpenRouterModel(getSavedOpenRouterModel());
      setHasSavedGeminiKey(Boolean(savedGKey));
      setHasSavedOpenRouterKey(Boolean(savedOrKey));
      setPin('');
      setError(initialMessage || null);
      setMode('byok');
      window.setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [open, initialMessage]);

  if (!open) return null;

  const activeKey = provider === 'openrouter' ? openRouterKey : geminiKey;
  const activeHasSavedKey =
    provider === 'openrouter' ? hasSavedOpenRouterKey : hasSavedGeminiKey;

  const openRouterPresetValue = isPresetOpenRouterModel(openRouterModel.trim())
    ? openRouterModel.trim()
    : CUSTOM_MODEL_OPTION;

  const handleSaveByok = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedKey = activeKey.trim();
    if (!cleanedKey) {
      setError(
        provider === 'openrouter'
          ? 'OpenRouter API キーを入力してください。'
          : 'Gemini API キーを入力してください。'
      );
      return;
    }

    const cleanedModel =
      provider === 'openrouter' ? openRouterModel.trim() : geminiModel.trim();
    if (!cleanedModel) {
      setError('使用するモデル ID を選択または入力してください。');
      return;
    }

    saveAiProvider(provider);
    if (provider === 'openrouter') {
      saveOpenRouterApiKey(cleanedKey);
      saveOpenRouterModel(cleanedModel);
      setHasSavedOpenRouterKey(true);
    } else {
      saveGeminiApiKey(cleanedKey);
      saveGeminiModel(cleanedModel);
      setHasSavedGeminiKey(true);
    }

    onSettingsSaved?.();

    if (modeIntent === 'settings') {
      onClose();
      return;
    }

    onVerified({
      provider,
      apiKey: cleanedKey,
      model: cleanedModel,
    });
  };

  const handleClearKey = () => {
    if (provider === 'openrouter') {
      clearSavedOpenRouterApiKey();
      setOpenRouterKey('');
      setHasSavedOpenRouterKey(false);
      setError('保存済みの OpenRouter API キーを削除しました（Gemini キーは保持されます）。');
    } else {
      clearSavedGeminiApiKey();
      setGeminiKey('');
      setHasSavedGeminiKey(false);
      setError('保存済みの Gemini API キーを削除しました（OpenRouter キーは保持されます）。');
    }
    onSettingsSaved?.();
  };

  const handleSubmitPin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pin.trim();
    if (!cleaned) {
      setError('PINコードを入力してください。');
      return;
    }
    setVerifying(true);
    setError(null);
    try {
      await verifyAppPin(cleaned);
      saveAiProvider('gemini');
      onSettingsSaved?.();
      if (modeIntent === 'settings') {
        onClose();
        return;
      }
      onVerified({ provider: 'gemini', pin: cleaned });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PINコードが正しくありません。');
      setPin('');
      inputRef.current?.focus();
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-auth-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {mode === 'byok' ? (
              <KeyRound className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
            ) : (
              <Lock className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
            )}
            <h3
              id="ai-auth-modal-title"
              className="text-sm font-semibold text-[var(--text-primary)]"
            >
              AI プロバイダー設定（BYOK）
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!staticMode && (
          <div className="grid grid-cols-2 gap-1 p-1 rounded bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-xs">
            <button
              type="button"
              onClick={() => {
                setMode('byok');
                setError(null);
              }}
              className={`py-1.5 rounded font-medium transition-colors cursor-pointer ${
                mode === 'byok'
                  ? 'bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] border border-[var(--border-strong)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              自分のAPIキー（推奨）
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('pin');
                setError(null);
              }}
              className={`py-1.5 rounded font-medium transition-colors cursor-pointer ${
                mode === 'pin'
                  ? 'bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] border border-[var(--border-strong)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              セルフホストPIN
            </button>
          </div>
        )}

        {mode === 'byok' ? (
          <form onSubmit={handleSaveByok} className="space-y-3.5">
            {/* Provider Switcher */}
            <div className="space-y-1.5">
              <span className="block text-xs text-[var(--text-secondary)]">
                AI プロバイダー
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 rounded bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setProvider('gemini');
                    setError(null);
                  }}
                  className={`py-1.5 px-2 rounded font-medium transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                    provider === 'gemini'
                      ? 'bg-[var(--accent-primary-soft)] text-[var(--text-primary)] border border-[var(--accent-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                  }`}
                >
                  <span className="truncate">Gemini（Google AI Studio）</span>
                  {hasSavedGeminiKey && (
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-[var(--accent-emerald)] shrink-0"
                      title="APIキー保存済"
                    />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProvider('openrouter');
                    setError(null);
                  }}
                  className={`py-1.5 px-2 rounded font-medium transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                    provider === 'openrouter'
                      ? 'bg-[var(--accent-primary-soft)] text-[var(--text-primary)] border border-[var(--accent-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                  }`}
                >
                  <span className="truncate">OpenRouter</span>
                  {hasSavedOpenRouterKey && (
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-[var(--accent-emerald)] shrink-0"
                      title="APIキー保存済"
                    />
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-1.5 text-xs text-[var(--text-secondary)] leading-relaxed">
              <p>
                {modeIntent === 'settings'
                  ? '使用するプロバイダー・API キー・モデルを設定します。各プロバイダーのキーは個別に保持されます。'
                  : `「${actionLabel}」を実行するには、選択中プロバイダーの API キーを入力してください。`}
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                設定と API キーはこのブラウザの <code className="font-mono-num">localStorage</code> のみに保存され、選択した API へ直接送信されます（外部サーバーへの保存は一切行いません）。
              </p>
              {provider === 'gemini' ? (
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[var(--accent-primary)] hover:underline font-medium"
                >
                  <span>Google AI Studio で無料枠 API キーを取得</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              ) : (
                <a
                  href="https://openrouter.ai/keys"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[var(--accent-primary)] hover:underline font-medium"
                >
                  <span>OpenRouter で API キーを取得（無料 :free モデル対応）</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>

            {provider === 'gemini' ? (
              <div className="space-y-2.5">
                <div>
                  <label className="block text-xs text-[var(--text-secondary)] mb-1">
                    Gemini API キー
                  </label>
                  <input
                    ref={inputRef}
                    type="password"
                    autoComplete="off"
                    value={geminiKey}
                    onChange={(e) => setGeminiKey(e.target.value)}
                    placeholder="AIza..."
                    className="w-full px-3 py-2 text-xs font-mono-num rounded bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                  />
                </div>

                <div>
                  <label className="block text-xs text-[var(--text-secondary)] mb-1">
                    使用モデル（Gemini）
                  </label>
                  <select
                    value={geminiModel}
                    onChange={(e) => setGeminiModel(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                  >
                    {AVAILABLE_GEMINI_MODELS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div>
                  <label className="block text-xs text-[var(--text-secondary)] mb-1">
                    OpenRouter API キー
                  </label>
                  <input
                    ref={inputRef}
                    type="password"
                    autoComplete="off"
                    value={openRouterKey}
                    onChange={(e) => setOpenRouterKey(e.target.value)}
                    placeholder="sk-or-v1-..."
                    className="w-full px-3 py-2 text-xs font-mono-num rounded bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                  />
                </div>

                <div>
                  <label className="block text-xs text-[var(--text-secondary)] mb-1">
                    プリセットモデル（OpenRouter）
                  </label>
                  <select
                    value={openRouterPresetValue}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === CUSTOM_MODEL_OPTION) {
                        if (isPresetOpenRouterModel(openRouterModel.trim())) {
                          setOpenRouterModel('');
                        }
                      } else {
                        setOpenRouterModel(val);
                      }
                    }}
                    className="w-full px-3 py-2 text-xs rounded bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                  >
                    {AVAILABLE_OPENROUTER_MODELS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                    <option value={CUSTOM_MODEL_OPTION}>
                      カスタムモデル ID を手入力…
                    </option>
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs text-[var(--text-secondary)]">
                      モデル ID（任意の OpenRouter ID を手入力可）
                    </label>
                    {openRouterModel.trim() !== DEFAULT_OPENROUTER_MODEL && (
                      <button
                        type="button"
                        onClick={() => setOpenRouterModel(DEFAULT_OPENROUTER_MODEL)}
                        className="text-[11px] text-[var(--accent-primary)] hover:underline cursor-pointer"
                      >
                        既定に戻す
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    autoComplete="off"
                    spellCheck={false}
                    value={openRouterModel}
                    onChange={(e) => setOpenRouterModel(e.target.value)}
                    placeholder="例: openrouter/free / anthropic/claude-sonnet-4"
                    className="w-full px-3 py-2 text-xs font-mono-num rounded bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                  />
                </div>
              </div>
            )}

            {error && (
              <p className="text-xs text-[var(--accent-rose)] leading-snug">{error}</p>
            )}

            <div className="flex items-center justify-between gap-2 pt-1">
              {activeHasSavedKey ? (
                <button
                  type="button"
                  onClick={handleClearKey}
                  className="inline-flex items-center gap-1 px-2.5 py-2 text-xs rounded border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--accent-rose)] hover:border-[var(--accent-rose)] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>キー削除</span>
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-2 text-xs rounded border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  キャンセル
                </button>
                <button
                  type="submit"
                  disabled={
                    activeKey.trim().length === 0 ||
                    (provider === 'openrouter' && openRouterModel.trim().length === 0)
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded border border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{modeIntent === 'settings' ? '設定を保存' : '保存して実行'}</span>
                </button>
              </div>
            </div>
          </form>
        ) : (
          <form onSubmit={handleSubmitPin} className="space-y-3">
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              セルフホストサーバーで <code className="font-mono-num">APP_PIN</code> を設定している場合、PINコードを入力してください（サーバー側の Gemini API を使用します）。
            </p>
            <input
              ref={inputRef}
              type="password"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={16}
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="••••"
              className="w-full px-3 py-2.5 text-center text-lg font-mono-num tracking-[0.45em] rounded bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
            />

            {error && (
              <p className="text-xs text-[var(--accent-rose)] leading-snug">{error}</p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-2 text-xs rounded border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] whitespace-nowrap shrink-0 cursor-pointer"
              >
                キャンセル
              </button>
              <button
                type="submit"
                disabled={verifying || pin.trim().length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded border border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {verifying && <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />}
                <span>{modeIntent === 'settings' ? '認証して保存' : '認証して実行'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
