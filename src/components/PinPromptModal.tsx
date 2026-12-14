import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, KeyRound, Lock, RefreshCw, Trash2, X } from 'lucide-react';
import {
  AVAILABLE_GEMINI_MODELS,
  clearSavedGeminiApiKey,
  getSavedGeminiApiKey,
  getSavedGeminiModel,
  isStaticDemoMode,
  saveGeminiApiKey,
  saveGeminiModel,
  verifyAppPin,
} from '../lib/geminiClient';

interface PinPromptModalProps {
  open: boolean;
  actionLabel: string;
  initialMessage?: string | null;
  onClose: () => void;
  onVerified: (result: { apiKey?: string; pin?: string }) => void;
}

export const PinPromptModal: React.FC<PinPromptModalProps> = ({
  open,
  actionLabel,
  initialMessage,
  onClose,
  onVerified,
}) => {
  const staticMode = isStaticDemoMode();
  const [mode, setMode] = useState<'byok' | 'pin'>('byok');
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState(() => getSavedGeminiModel());
  const [pin, setPin] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setApiKey(getSavedGeminiApiKey() ?? '');
      setModel(getSavedGeminiModel());
      setPin('');
      setError(initialMessage || null);
      setMode('byok');
      window.setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [open, initialMessage]);

  if (!open) return null;

  const handleSaveByok = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = apiKey.trim();
    if (!cleaned) {
      setError('Gemini API キーを入力してください。');
      return;
    }
    saveGeminiApiKey(cleaned);
    saveGeminiModel(model);
    onVerified({ apiKey: cleaned });
  };

  const handleClearKey = () => {
    clearSavedGeminiApiKey();
    setApiKey('');
    setError('保存済みの Gemini API キーを削除しました。');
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
      onVerified({ pin: cleaned });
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
      aria-labelledby="gemini-auth-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {mode === 'byok' ? (
              <KeyRound className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
            ) : (
              <Lock className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
            )}
            <h3 id="gemini-auth-modal-title" className="text-sm font-semibold text-[var(--text-primary)]">
              Gemini AI 設定（BYOK）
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
            <div className="space-y-1.5 text-xs text-[var(--text-secondary)] leading-relaxed">
              <p>
                「{actionLabel}」を実行するには、ご自身の Gemini API キーを入力してください。
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                API キーはこのブラウザの <code className="font-mono-num">localStorage</code> のみに保存され、Google Gemini API へ直接送信されます（外部サーバーへの保存は一切行いません）。
              </p>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[var(--accent-primary)] hover:underline font-medium"
              >
                <span>Google AI Studio で無料枠 API キーを取得</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <div className="space-y-2.5">
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">
                  Gemini API キー
                </label>
                <input
                  ref={inputRef}
                  type="password"
                  autoComplete="off"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="AIza..."
                  className="w-full px-3 py-2 text-xs font-mono-num rounded bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                />
              </div>

              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">
                  使用モデル
                </label>
                <select
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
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

            {error && (
              <p className="text-xs text-[var(--accent-rose)] leading-snug">{error}</p>
            )}

            <div className="flex items-center justify-between gap-2 pt-1">
              {getSavedGeminiApiKey() ? (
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
                  disabled={apiKey.trim().length === 0}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded border border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>保存して実行</span>
                </button>
              </div>
            </div>
          </form>
        ) : (
          <form onSubmit={handleSubmitPin} className="space-y-3">
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              セルフホストサーバーで <code className="font-mono-num">APP_PIN</code> を設定している場合、PINコードを入力してください。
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
                <span>認証して実行</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
