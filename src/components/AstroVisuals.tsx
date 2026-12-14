import React from 'react';
import type { ColdLevel, DewLevel, HourlyAstroWeather, WindLevel } from '../types/astro';

/**
 * リアルな月の満ち欠け SVG イラスト（北半球・日本基準）
 * moonAge: 0〜29.53（0〜14.765 が満ちていく月＝右側が光る、14.765〜29.53 が欠けていく月＝左側が光る）
 * illumination: 0〜100 (%)
 */
interface RealMoonPhaseSvgProps {
  moonAge: number;
  illumination: number;
  size?: number;
  className?: string;
}

export const RealMoonPhaseSvg: React.FC<RealMoonPhaseSvgProps> = ({
  moonAge,
  illumination,
  size = 24,
  className = '',
}) => {
  const r = 10;
  const cx = 12;
  const cy = 12;
  const frac = Math.max(0, Math.min(1, illumination / 100));
  const isWaxing = moonAge < 14.765;

  // Build exact illuminated lunar disc path using outer semicircle + elliptical terminator
  // k = 1 - 2 * frac maps frac: 0 -> +1, 0.5 -> 0, 1 -> -1
  const rx = Math.abs(1 - 2 * frac) * r;
  let litPath = '';

  if (frac >= 0.99) {
    litPath = ''; // Draw full circle
  } else if (frac <= 0.01) {
    litPath = ''; // Pure new moon
  } else if (isWaxing) {
    // Right limb is always lit: top (12, 2) -> bottom (12, 22) via right semicircle (sweep=1)
    // Return via terminator ellipse: if frac > 0.5 (gibbous), bulge left (sweep=1); if frac < 0.5 (crescent), bulge right (sweep=0)
    const sweepTerm = frac > 0.5 ? 1 : 0;
    litPath = `M ${cx} ${cy - r} A ${r} ${r} 0 0 1 ${cx} ${cy + r} A ${rx.toFixed(2)} ${r} 0 0 ${sweepTerm} ${cx} ${cy - r} Z`;
  } else {
    // Waning: left limb is always lit: top (12, 2) -> bottom (12, 22) via left semicircle (sweep=0)
    // Return via terminator ellipse: if frac > 0.5 (gibbous), bulge right (sweep=0); if frac < 0.5 (crescent), bulge left (sweep=1)
    const sweepTerm = frac > 0.5 ? 0 : 1;
    litPath = `M ${cx} ${cy - r} A ${r} ${r} 0 0 0 ${cx} ${cy + r} A ${rx.toFixed(2)} ${r} 0 0 ${sweepTerm} ${cx} ${cy - r} Z`;
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={`shrink-0 ${className}`}
      aria-label={`月齢${moonAge.toFixed(1)} 輝面比${Math.round(illumination)}%`}
    >
      {/* Unlit lunar body */}
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="var(--svg-moon-dark)"
        stroke="var(--svg-moon-rim)"
        strokeWidth="1"
      />
      {/* Illuminated portion */}
      {frac >= 0.99 ? (
        <circle cx={cx} cy={cy} r={r - 0.3} fill="var(--svg-moon-lit)" />
      ) : frac > 0.01 ? (
        <path d={litPath} fill="var(--svg-moon-lit)" />
      ) : null}
      {/* Subtle maria texture hint (theme-safe low-opacity overlay) */}
      <circle cx={9.5} cy={9.5} r={1.8} fill="var(--svg-moon-dark)" opacity="0.16" />
      <circle cx={14.5} cy={13.5} r={2.2} fill="var(--svg-moon-dark)" opacity="0.14" />
    </svg>
  );
};

/**
 * 空の移り変わり絵巻バー（18:00〜翌09:00）
 */
interface SkyEmakiBarProps {
  hours: HourlyAstroWeather[];
  moonriseLabel: string;
  moonsetLabel: string;
  selectedIdx: number;
  onSelectIdx: (idx: number) => void;
}

function timeLabelToFraction(label: string, hours: HourlyAstroWeather[]): number | null {
  if (!label || label === 'なし' || !label.includes(':') || hours.length < 2) return null;
  const [hh, mm] = label.split(':').map(Number);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return null;
  // Hours span from 18:00 (0h) to next day 09:00 (15h)
  const relHour = hh >= 18 ? hh - 18 + mm / 60 : hh + 6 + mm / 60;
  if (relHour < 0 || relHour > 15) return null;
  return relHour / 15;
}

export const SkyEmakiBar: React.FC<SkyEmakiBarProps> = ({
  hours,
  moonriseLabel,
  moonsetLabel,
  selectedIdx,
  onSelectIdx,
}) => {
  if (hours.length === 0) return null;

  const moonriseFrac = timeLabelToFraction(moonriseLabel, hours);
  const moonsetFrac = timeLabelToFraction(moonsetLabel, hours);

  const colorForHour = (h: HourlyAstroWeather): string => {
    if (h.sunAltitude >= 0) return 'var(--sky-sunrise)';
    if (h.sunAltitude > -12) return h.hour >= 18 ? 'var(--sky-dusk)' : 'var(--sky-dawn)';
    if (h.sunAltitude > -18) return 'var(--sky-twilight)';
    if (h.isDarkWindow) return 'var(--sky-dark)';
    return 'var(--sky-moonlit)';
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
        <span className="font-semibold text-[var(--text-primary)]">
          空の移り変わり絵巻（18:00 → 翌09:00・タップで時刻選択）
        </span>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px]">
          <span className="inline-flex items-center gap-1">
            <span className="inline-block w-2 h-2 rounded-full bg-[var(--svg-star)]" />
            完全暗夜
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block w-2 h-2 rounded-full bg-[var(--accent-primary)]" />
            銀河コア好機
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block w-2.5 h-1 rounded bg-[var(--accent-amber)]" />
            早朝雲海帯(04-08時)
          </span>
        </div>
      </div>

      {/* Emaki visual ribbon */}
      <div className="relative rounded-md border border-[var(--border-hairline)] overflow-hidden bg-[var(--bg-canvas)]">
        <div className="grid grid-cols-16 h-12 sm:h-14 relative" style={{ gridTemplateColumns: `repeat(${hours.length}, minmax(0, 1fr))` }}>
          {hours.map((h, idx) => {
            const isSelected = idx === selectedIdx;
            const isSocBand = h.hour >= 4 && h.hour <= 8;
            const hasHighSoc = (h.seaOfCloudsScore ?? 0) >= 55;
            return (
              <button
                key={h.isoTime}
                type="button"
                onClick={() => onSelectIdx(idx)}
                title={`${h.displayHour} 星空${h.starScore}点${h.seaOfCloudsScore !== null ? ` / 雲海${h.seaOfCloudsScore}点` : ''}`}
                style={{ backgroundColor: colorForHour(h) }}
                className={`relative h-full border-r border-[var(--border-hairline)]/40 last:border-r-0 transition-opacity cursor-pointer flex flex-col items-center justify-between py-1 ${
                  isSelected ? 'ring-2 ring-inset ring-[var(--accent-primary)] z-10' : 'hover:opacity-90'
                }`}
              >
                {/* Star glints during dark window */}
                {h.isDarkWindow && (
                  <svg viewBox="0 0 24 14" className="w-5 h-3 overflow-visible">
                    <circle cx="6" cy="5" r="1.2" fill="var(--svg-star)" opacity="0.9" />
                    <circle cx="17" cy="4" r="1" fill="var(--svg-star)" opacity="0.7" />
                    {h.isMilkyWayCoreTime && (
                      <circle cx="12" cy="9" r="1.9" fill="var(--accent-primary)" />
                    )}
                  </svg>
                )}

                {/* Sunrise / dusk solar dot */}
                {h.sunAltitude >= -6 && (
                  <svg viewBox="0 0 16 10" className="w-4 h-2.5">
                    <circle cx="8" cy="7" r="3" fill="var(--accent-amber)" opacity="0.85" />
                  </svg>
                )}

                {/* Early morning Sea-of-Clouds wavy fog motif */}
                {isSocBand && (
                  <svg viewBox="0 0 28 10" className="w-full h-2.5 mt-auto">
                    <path
                      d="M0 6 Q7 2 14 6 T28 6 L28 10 L0 10 Z"
                      fill="var(--svg-fog-fill)"
                      opacity={hasHighSoc ? 0.55 : 0.25}
                    />
                  </svg>
                )}
              </button>
            );
          })}

          {/* Moonrise / Moonset markers */}
          {moonriseFrac !== null && (
            <div
              style={{ left: `${moonriseFrac * 100}%` }}
              className="pointer-events-none absolute top-0 bottom-0 w-px bg-[var(--accent-amber)] z-20"
            >
              <span className="absolute top-0.5 -translate-x-1/2 px-1 rounded text-[9px] font-mono-num bg-[var(--bg-canvas)]/90 text-[var(--accent-amber)] whitespace-nowrap">
                月出{moonriseLabel}
              </span>
            </div>
          )}
          {moonsetFrac !== null && (
            <div
              style={{ left: `${moonsetFrac * 100}%` }}
              className="pointer-events-none absolute top-0 bottom-0 w-px bg-[var(--accent-primary)] z-20"
            >
              <span className="absolute bottom-0.5 -translate-x-1/2 px-1 rounded text-[9px] font-mono-num bg-[var(--bg-canvas)]/90 text-[var(--accent-primary)] whitespace-nowrap">
                月入{moonsetLabel}
              </span>
            </div>
          )}
        </div>

        {/* Bottom time axis labels */}
        <div className="grid grid-cols-8 bg-[var(--bg-canvas)] border-t border-[var(--border-hairline)] px-1 py-1 text-[10px] font-mono-num text-[var(--text-muted)]">
          {['18:00', '20:00', '22:00', '00:00', '02:00', '04:00', '06:00', '08:00'].map((t) => (
            <span key={t} className="text-center">
              {t.slice(0, 2)}時
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};

/**
 * レンズ結露＆ヒーター加温イラスト＋Whバッテリーゲージ
 */
export const LensHeaterIllustrationSvg: React.FC<{
  dewLevel: DewLevel;
  estimatedWh: number;
}> = ({ dewLevel, estimatedWh }) => {
  const showHeat = dewLevel !== 'low' || estimatedWh > 0;
  const showDrops = dewLevel === 'danger' || dewLevel === 'caution';
  // Compare against a typical 10,000mAh (~37Wh) USB power bank
  const batteryPct = Math.min(100, Math.round((estimatedWh / 37) * 100));

  return (
    <div className="flex items-center gap-2.5 shrink-0">
      <svg width="46" height="46" viewBox="0 0 48 48" aria-hidden="true" className="shrink-0">
        {/* Camera lens barrel */}
        <rect
          x="10"
          y="16"
          width="28"
          height="22"
          rx="4"
          fill="var(--bg-canvas)"
          stroke="var(--svg-camera)"
          strokeWidth="1.5"
        />
        {/* Front glass element */}
        <circle
          cx="24"
          cy="27"
          r="8"
          fill="var(--bg-surface-elevated)"
          stroke="var(--accent-primary)"
          strokeWidth="1.5"
        />
        <circle cx="24" cy="27" r="4" fill="var(--bg-canvas)" stroke="var(--border-strong)" strokeWidth="1" />
        {/* Heater strap band */}
        {showHeat && (
          <rect
            x="10"
            y="18"
            width="28"
            height="4"
            fill="var(--svg-heat)"
            opacity="0.7"
          />
        )}
        {/* Heat waves above lens */}
        {showHeat && (
          <g stroke="var(--svg-heat)" strokeWidth="1.4" fill="none" strokeLinecap="round">
            <path d="M18 12 Q16 9 18 6" />
            <path d="M24 12 Q22 9 24 6" />
            <path d="M30 12 Q28 9 30 6" />
          </g>
        )}
        {/* Dew droplets */}
        {showDrops && (
          <g fill="var(--svg-water-drop)">
            <path d="M39 20 C39 20 42 24 42 26 A3 3 0 0 1 36 26 C36 24 39 20 39 20 Z" />
            {dewLevel === 'danger' && (
              <path d="M9 28 C9 28 11.5 31.5 11.5 33 A2.5 2.5 0 0 1 6.5 33 C6.5 31.5 9 28 9 28 Z" />
            )}
          </g>
        )}
      </svg>
      {/* Compact Wh bar gauge */}
      <div className="w-16 space-y-1 hidden sm:block">
        <div className="text-[9px] font-mono-num text-[var(--text-muted)] text-right">
          10Ah比 {batteryPct}%
        </div>
        <div className="h-2 rounded-full bg-[var(--bg-canvas)] border border-[var(--border-hairline)] overflow-hidden">
          <div
            style={{ width: `${Math.max(6, batteryPct)}%` }}
            className="h-full bg-[var(--accent-amber)] transition-all"
          />
        </div>
      </div>
    </div>
  );
};

/**
 * 風速イラスト：無風時は「湖面逆さ星リフレクション絵」、強風時は「三脚揺れ警戒絵」
 */
export const WindTripodIllustrationSvg: React.FC<{ windLevel: WindLevel }> = ({ windLevel }) => {
  if (windLevel === 'calm') {
    // Lake mirror reflection with stars
    return (
      <svg width="46" height="46" viewBox="0 0 48 48" aria-hidden="true" className="shrink-0">
        {/* Sky stars */}
        <circle cx="14" cy="10" r="1.5" fill="var(--svg-star)" />
        <circle cx="24" cy="7" r="2" fill="var(--accent-primary)" />
        <circle cx="34" cy="12" r="1.3" fill="var(--svg-star)" />
        {/* Mountain & mirror reflection */}
        <path d="M4 25 L16 14 L26 22 L35 16 L44 25 Z" fill="var(--svg-mountain-mid)" />
        <line x1="3" y1="25" x2="45" y2="25" stroke="var(--accent-primary)" strokeWidth="1" opacity="0.7" />
        {/* Reflected mountain & inverted stars */}
        <path d="M4 25 L16 36 L26 28 L35 34 L44 25 Z" fill="var(--svg-basin-water)" opacity="0.85" />
        <circle cx="14" cy="39" r="1.3" fill="var(--svg-star)" opacity="0.6" />
        <circle cx="24" cy="42" r="1.7" fill="var(--accent-primary)" opacity="0.65" />
        <line x1="12" y1="31" x2="36" y2="31" stroke="var(--svg-star)" strokeWidth="0.8" opacity="0.35" />
      </svg>
    );
  }

  const isShaking = windLevel === 'moderate' || windLevel === 'strong';
  return (
    <svg width="46" height="46" viewBox="0 0 48 48" aria-hidden="true" className="shrink-0">
      {/* Wind streaks */}
      <g
        stroke={isShaking ? 'var(--accent-rose)' : 'var(--text-secondary)'}
        strokeWidth="1.5"
        strokeLinecap="round"
        fill="none"
      >
        <path d="M4 13 H19 C22 13 22 9 19 9" />
        <path d="M6 20 H16" />
        {windLevel === 'strong' && <path d="M4 27 H14" />}
      </g>
      {/* Camera on tripod */}
      <rect
        x="23"
        y="12"
        width="12"
        height="8"
        rx="1.5"
        fill="var(--bg-canvas)"
        stroke="var(--svg-camera)"
        strokeWidth="1.5"
      />
      <line x1="29" y1="20" x2="21" y2="41" stroke="var(--svg-camera)" strokeWidth="1.6" />
      <line x1="29" y1="20" x2="29" y2="42" stroke="var(--svg-camera)" strokeWidth="1.6" />
      <line x1="29" y1="20" x2="37" y2="41" stroke="var(--svg-camera)" strokeWidth="1.6" />
      {/* Shake arcs when windy */}
      {isShaking && (
        <g stroke="var(--accent-amber)" strokeWidth="1.4" fill="none" strokeLinecap="round">
          <path d="M38 11 Q42 15 38 19" />
          <path d="M41 9 Q46 15 41 21" />
        </g>
      )}
    </svg>
  );
};

/**
 * 低温温度計＆バッテリー保温イラスト
 */
export const ColdBatteryIllustrationSvg: React.FC<{
  coldLevel: ColdLevel;
  minTemp: number | null;
}> = ({ coldLevel, minTemp }) => {
  // Normalize temperature -10°C..25°C -> mercury height
  const t = minTemp ?? 10;
  const ratio = Math.max(0.12, Math.min(0.95, (t + 10) / 35));
  const mercuryTop = 31 - ratio * 22;

  return (
    <svg width="46" height="46" viewBox="0 0 48 48" aria-hidden="true" className="shrink-0">
      {/* Thermometer tube */}
      <rect
        x="11"
        y="7"
        width="7"
        height="26"
        rx="3.5"
        fill="var(--bg-canvas)"
        stroke="var(--svg-camera)"
        strokeWidth="1.4"
      />
      <circle
        cx="14.5"
        cy="35"
        r="5.5"
        fill="var(--bg-canvas)"
        stroke="var(--svg-camera)"
        strokeWidth="1.4"
      />
      {/* Mercury level */}
      <rect
        x="13"
        y={mercuryTop}
        width="3"
        height={35 - mercuryTop}
        rx="1.5"
        fill={
          coldLevel === 'freezing'
            ? 'var(--accent-rose)'
            : coldLevel === 'cold'
              ? 'var(--accent-amber)'
              : 'var(--accent-primary)'
        }
      />
      <circle
        cx="14.5"
        cy="35"
        r="3.4"
        fill={
          coldLevel === 'freezing'
            ? 'var(--accent-rose)'
            : coldLevel === 'cold'
              ? 'var(--accent-amber)'
              : 'var(--accent-primary)'
        }
      />
      {/* Camera battery with thermal shield */}
      <rect
        x="26"
        y="16"
        width="14"
        height="21"
        rx="2"
        fill="var(--bg-canvas)"
        stroke={coldLevel === 'normal' ? 'var(--text-secondary)' : 'var(--accent-amber)'}
        strokeWidth="1.4"
      />
      <rect x="30" y="13" width="6" height="3" rx="0.8" fill="var(--svg-camera)" />
      {/* Charge bars */}
      <rect x="29" y="29" width="8" height="4" rx="0.8" fill="var(--accent-primary)" />
      <rect
        x="29"
        y="23"
        width="8"
        height="4"
        rx="0.8"
        fill={coldLevel === 'freezing' ? 'var(--accent-rose)' : 'var(--accent-primary)'}
        opacity={coldLevel === 'freezing' ? 0.5 : 0.9}
      />
      {coldLevel === 'freezing' && (
        <path
          d="M33 7 L33 11 M31 9 L35 9"
          stroke="var(--accent-rose)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
};

/**
 * スコア用ミニ円形リングゲージ（モバイルタイムライン・カード用）
 */
export const MiniRingGauge: React.FC<{
  score: number | null;
  label: string;
  tone?: 'primary' | 'amber';
  size?: number;
}> = ({ score, label, tone = 'primary', size = 40 }) => {
  const r = 15;
  const circ = 2 * Math.PI * r;
  const pct = score !== null ? Math.max(0, Math.min(100, score)) : 0;
  const offset = circ * (1 - pct / 100);
  const strokeColor =
    score === null || score === 0
      ? 'var(--border-strong)'
      : tone === 'amber'
        ? 'var(--accent-amber)'
        : pct >= 70
          ? 'var(--accent-primary)'
          : pct >= 45
            ? 'var(--accent-amber)'
            : 'var(--text-secondary)';

  return (
    <div className="flex flex-col items-center shrink-0">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox="0 0 38 38" className="-rotate-90">
          <circle
            cx="19"
            cy="19"
            r={r}
            fill="none"
            stroke="var(--border-hairline)"
            strokeWidth="3.2"
          />
          {score !== null && score > 0 && (
            <circle
              cx="19"
              cy="19"
              r={r}
              fill="none"
              stroke={strokeColor}
              strokeWidth="3.2"
              strokeDasharray={circ}
              strokeDashoffset={offset}
              strokeLinecap="round"
            />
          )}
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-[11px] font-mono-num font-bold text-[var(--text-primary)]">
          {score !== null ? score : '--'}
        </span>
      </div>
      <span className="text-[9px] text-[var(--text-muted)] leading-none mt-0.5">{label}</span>
    </div>
  );
};

/**
 * 上・中・下 3段ミニ雲レイヤー図（スマホカード行用）
 */
export const MiniCloudLayersSvg: React.FC<{
  high: number | null;
  mid: number | null;
  low: number | null;
}> = ({ high, mid, low }) => {
  const rows = [
    { key: '上', val: high ?? 0, color: 'var(--chart-cloud-high)' },
    { key: '中', val: mid ?? 0, color: 'var(--chart-cloud-mid)' },
    { key: '下', val: low ?? 0, color: 'var(--chart-cloud-low)' },
  ];

  return (
    <div className="w-[68px] space-y-1 shrink-0" aria-label={`上層${high ?? '-'}% 中層${mid ?? '-'}% 下層${low ?? '-'}%`}>
      {rows.map((r) => (
        <div key={r.key} className="flex items-center gap-1">
          <span className="text-[9px] font-mono-num text-[var(--text-muted)] w-3">{r.key}</span>
          <div className="flex-1 h-1.5 rounded-sm bg-[var(--bg-canvas)] border border-[var(--border-hairline)] overflow-hidden">
            <div
              style={{
                width: `${Math.max(0, Math.min(100, r.val))}%`,
                backgroundColor: r.color,
              }}
              className="h-full"
            />
          </div>
        </div>
      ))}
    </div>
  );
};
