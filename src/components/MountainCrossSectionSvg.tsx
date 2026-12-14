import React from 'react';
import type { HourlyAstroWeather, Spot } from '../types/astro';
import { RealMoonPhaseSvg } from './AstroVisuals';

interface MountainCrossSectionSvgProps {
  spot: Spot;
  hour: HourlyAstroWeather;
  elevation: number | null;
  basinElevation: number | null;
  isStarPeak: boolean;
  isSocPeak: boolean;
  onSelectStarPeak: () => void;
  onSelectSocPeak: () => void;
}

const STAR_COORDS = [
  { x: 46, y: 20, r: 1.3 },
  { x: 92, y: 34, r: 1.0 },
  { x: 145, y: 18, r: 1.5 },
  { x: 205, y: 28, r: 1.1 },
  { x: 256, y: 16, r: 1.6 },
  { x: 312, y: 31, r: 1.2 },
  { x: 368, y: 19, r: 1.4 },
  { x: 424, y: 29, r: 1.1 },
  { x: 118, y: 52, r: 0.9 },
  { x: 282, y: 48, r: 1.0 },
  { x: 392, y: 50, r: 1.0 },
];

function CloudCluster({
  x,
  y,
  scale = 1,
  fill,
  opacity,
  wispy = false,
}: {
  x: number;
  y: number;
  scale?: number;
  fill: string;
  opacity: number;
  wispy?: boolean;
}) {
  if (opacity <= 0.04) return null;
  if (wispy) {
    return (
      <g transform={`translate(${x},${y}) scale(${scale})`} opacity={opacity}>
        <ellipse cx="0" cy="0" rx="34" ry="4.5" fill={fill} />
        <ellipse cx="20" cy="-2" rx="22" ry="3.5" fill={fill} />
        <ellipse cx="-18" cy="2" rx="18" ry="3" fill={fill} />
      </g>
    );
  }
  return (
    <g transform={`translate(${x},${y}) scale(${scale})`} opacity={opacity}>
      <ellipse cx="0" cy="4" rx="28" ry="9" fill={fill} />
      <circle cx="-12" cy="0" r="9.5" fill={fill} />
      <circle cx="2" cy="-3" r="11.5" fill={fill} />
      <circle cx="15" cy="1" r="8.5" fill={fill} />
    </g>
  );
}

export const MountainCrossSectionSvg: React.FC<MountainCrossSectionSvgProps> = ({
  spot,
  hour,
  elevation,
  basinElevation,
  isStarPeak,
  isSocPeak,
  onSelectStarPeak,
  onSelectSocPeak,
}) => {
  const cHigh = hour.cloudHigh ?? 0;
  const cMid = hour.cloudMid ?? 0;
  const cLow = hour.cloudLow ?? 0;
  const cTotal = hour.cloudTotal ?? Math.max(cHigh, cMid, cLow);
  const isMorning = hour.hour >= 4 && hour.hour <= 9;
  const hasBasin = Boolean(spot.basinLat && spot.basinLon);

  // Star visibility scales inversely with cloud cover and twilight brightness
  const skyDarkFactor =
    hour.sunAltitude <= -18 ? 1 : hour.sunAltitude <= -6 ? 0.45 : 0.08;
  const starOpacity = Math.max(0, skyDarkFactor * (1 - cTotal / 120));

  // Fog / Sea of Clouds thickness & density driven by real score, basin RH, or low clouds
  const socStrength = (() => {
    if (hour.seaOfCloudsScore !== null) {
      return Math.max(0, Math.min(1, hour.seaOfCloudsScore / 100));
    }
    const rh = hour.basinHumidity ?? hour.humidity ?? 50;
    const rhFactor = Math.max(0, (rh - 72) / 28);
    const lowFactor = cLow / 100;
    return Math.min(0.85, Math.max(rhFactor * 0.75, lowFactor * 0.65));
  })();

  // Determine plain-language visual status
  const upperClear = cHigh <= 25 && cMid <= 25;
  const verdict = (() => {
    if (isMorning && (hour.seaOfCloudsScore ?? 0) >= 55 && upperClear) {
      return {
        label: '雲海×青空・星（雲の上に出られる好条件）',
        tone: 'text-[var(--accent-amber)]',
      };
    }
    if (hour.isDarkWindow && cTotal <= 20) {
      return {
        label: '上空クリア・完全暗夜（天の川・星景撮影ベスト）',
        tone: 'text-[var(--accent-primary)]',
      };
    }
    if (upperClear && cLow >= 45) {
      return {
        label: '上空は晴れ・低い雲/霧あり（標高次第で雲上チャンス）',
        tone: 'text-[var(--accent-amber)]',
      };
    }
    if (cTotal >= 70) {
      return {
        label: '雲厚め（上〜中層雲が多く視界制限リスク）',
        tone: 'text-[var(--accent-rose)]',
      };
    }
    return {
      label: `雲量 ${Math.round(cTotal)}%（晴れ間待ち・推移監視）`,
      tone: 'text-[var(--text-secondary)]',
    };
  })();

  // Cloud cluster positions per layer (how many visible scales with %)
  const highClusters = [85, 210, 340, 420].filter(
    (_, idx) => cHigh >= (idx + 1) * 20 - 12
  );
  const midClusters = [70, 175, 290, 405].filter(
    (_, idx) => cMid >= (idx + 1) * 20 - 12
  );
  const lowClusters = [110, 240, 375].filter(
    (_, idx) => cLow >= (idx + 1) * 24 - 14
  );

  // Fog height in valley (higher y = lower visually; valley floor ~230, lookout peak at y=148)
  const fogTopY = 224 - socStrength * 46; // rises up toward y=178 right below the lookout ridge!

  return (
    <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] rounded-md p-3.5 sm:p-4 flex flex-col justify-between space-y-3">
      {/* Header & Quick Night/Morning Switch */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            山・盆地・3層雲 断面イラスト
          </h3>
          <p className="text-[11px] text-[var(--text-secondary)] font-mono-num">
            表示時刻 {hour.displayHour} · 全雲量 {hour.cloudTotal !== null ? `${Math.round(hour.cloudTotal)}%` : '--'}
            {hour.seaOfCloudsScore !== null ? ` · 雲海スコア ${hour.seaOfCloudsScore}` : ''}
          </p>
        </div>

        <div className="inline-flex rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-0.5 text-[11px]">
          <button
            type="button"
            onClick={onSelectStarPeak}
            className={`px-2.5 py-1 rounded transition-colors whitespace-nowrap cursor-pointer ${
              isStarPeak
                ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] font-semibold'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            夜間(星空ピーク)
          </button>
          <button
            type="button"
            onClick={onSelectSocPeak}
            className={`px-2.5 py-1 rounded transition-colors whitespace-nowrap cursor-pointer ${
              isSocPeak
                ? 'bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] font-semibold'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            早朝(雲海ピーク)
          </button>
        </div>
      </div>

      {/* Responsive Cross-Section SVG */}
      <div className="rounded border border-[var(--border-hairline)] overflow-hidden bg-[var(--bg-canvas)]">
        <svg
          viewBox="0 0 480 250"
          className="w-full h-auto block select-none"
          role="img"
          aria-label={`${spot.name}の${hour.displayHour}時点の山・盆地・上中下層雲の断面図解`}
        >
          <defs>
            <linearGradient id="crossSkyGrad" x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor={isMorning ? 'var(--svg-sky-morning-top)' : 'var(--svg-sky-top)'}
              />
              <stop
                offset="100%"
                stopColor={isMorning ? 'var(--svg-sky-morning-bottom)' : 'var(--svg-sky-bottom)'}
              />
            </linearGradient>
            <linearGradient id="valleyFogGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--svg-fog-fill)" stopOpacity={0.18 + socStrength * 0.65} />
              <stop offset="100%" stopColor="var(--svg-fog-fill)" stopOpacity={0.08 + socStrength * 0.45} />
            </linearGradient>
          </defs>

          {/* Sky background */}
          <rect x="0" y="0" width="480" height="250" fill="url(#crossSkyGrad)" />

          {/* Stars */}
          {starOpacity > 0.05 && (
            <g opacity={starOpacity}>
              {STAR_COORDS.map((s, i) => (
                <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="var(--svg-star)" />
              ))}
            </g>
          )}

          {/* Moon in sky if above horizon */}
          {hour.moonAltitude > 0 && (
            <g transform={`translate(432, ${Math.max(16, 78 - hour.moonAltitude * 0.7)})`}>
              <RealMoonPhaseSvg
                moonAge={hour.moonAge}
                illumination={hour.moonIllumination}
                size={22}
              />
            </g>
          )}

          {/* Altitude guide dashed lines & 3-layer cloud labels */}
          <g stroke="var(--chart-grid)" strokeDasharray="3 3" strokeWidth="0.8" opacity="0.7">
            <line x1="0" y1="36" x2="480" y2="36" />
            <line x1="0" y1="74" x2="480" y2="74" />
            <line x1="0" y1="112" x2="480" y2="112" />
          </g>

          {/* HIGH CLOUDS (~6000m+) */}
          {highClusters.map((x, idx) => (
            <CloudCluster
              key={`h-${idx}`}
              x={x}
              y={28 + (idx % 2) * 5}
              scale={0.95}
              fill="var(--svg-cloud-high-fill)"
              opacity={Math.min(0.85, 0.22 + (cHigh / 100) * 0.65)}
              wispy
            />
          ))}

          {/* MID CLOUDS (~3000m) */}
          {midClusters.map((x, idx) => (
            <CloudCluster
              key={`m-${idx}`}
              x={x}
              y={66 + (idx % 2) * 6}
              scale={0.85}
              fill="var(--svg-cloud-mid-fill)"
              opacity={Math.min(0.85, 0.2 + (cMid / 100) * 0.68)}
            />
          ))}

          {/* LOW CLOUDS (~1200m) */}
          {lowClusters.map((x, idx) => (
            <CloudCluster
              key={`l-${idx}`}
              x={x}
              y={106 + (idx % 2) * 5}
              scale={0.95}
              fill="var(--svg-cloud-low-fill)"
              opacity={Math.min(0.88, 0.24 + (cLow / 100) * 0.68)}
            />
          ))}

          {/* Left-edge 3-layer telemetry labels */}
          <g className="font-mono-num" fontSize="9.5">
            <rect x="6" y="18" width="70" height="15" rx="2" fill="var(--bg-canvas)" opacity="0.78" />
            <text x="11" y="29" fill="var(--text-secondary)">
              上層 {hour.cloudHigh !== null ? `${Math.round(hour.cloudHigh)}%` : '--'}
            </text>

            <rect x="6" y="56" width="70" height="15" rx="2" fill="var(--bg-canvas)" opacity="0.78" />
            <text x="11" y="67" fill="var(--text-secondary)">
              中層 {hour.cloudMid !== null ? `${Math.round(hour.cloudMid)}%` : '--'}
            </text>

            <rect x="6" y="94" width="70" height="15" rx="2" fill="var(--bg-canvas)" opacity="0.78" />
            <text x="11" y="105" fill="var(--text-secondary)">
              下層 {hour.cloudLow !== null ? `${Math.round(hour.cloudLow)}%` : '--'}
            </text>
          </g>

          {/* Far mountain range silhouette */}
          <path
            d="M0 212 L68 164 L132 184 L208 158 L272 192 L352 152 L426 174 L480 156 L480 250 L0 250 Z"
            fill="var(--svg-mountain-far)"
          />

          {/* Basin / Lake surface at bottom right-center */}
          <rect x="190" y="222" width="215" height="28" fill="var(--svg-basin-water)" />
          <line
            x1="205"
            y1="230"
            x2="380"
            y2="230"
            stroke="var(--accent-primary)"
            strokeWidth="0.8"
            opacity="0.35"
          />

          {/* Dynamic Sea-of-Clouds / Basin Fog Layers */}
          {socStrength >= 0.14 && (
            <g>
              {/* Back billowing fog layer */}
              <path
                d={`M168 232 Q210 ${fogTopY - 6} 252 ${fogTopY + 4} T338 ${fogTopY + 2} T422 ${fogTopY + 8} L460 232 Z`}
                fill="url(#valleyFogGrad)"
              />
              {/* Front sea-of-clouds wave layer */}
              <path
                d={`M178 236 Q226 ${fogTopY + 6} 274 ${fogTopY + 12} T372 ${fogTopY + 10} T445 236 Z`}
                fill="var(--svg-fog-fill)"
                opacity={0.14 + socStrength * 0.48}
                stroke="var(--svg-fog-stroke)"
                strokeWidth="0.8"
                strokeOpacity={0.25 + socStrength * 0.35}
              />
            </g>
          )}

          {/* Foreground Mountain Lookout Peak (Left) + Opposite Ridge (Right) */}
          <path
            d="M0 250 L0 164 L64 152 L114 148 L150 154 L214 226 L388 226 L444 176 L480 172 L480 250 Z"
            fill="var(--svg-mountain-near)"
            stroke="var(--svg-mountain-ridge)"
            strokeWidth="1.2"
          />

          {/* DSLR Camera & Tripod icon perched on Lookout Summit (x=114, y=148) */}
          <g transform="translate(102, 124)">
            {/* Tripod legs */}
            <line x1="12" y1="11" x2="5" y2="24" stroke="var(--svg-camera)" strokeWidth="1.4" />
            <line x1="12" y1="11" x2="12" y2="24" stroke="var(--svg-camera)" strokeWidth="1.4" />
            <line x1="12" y1="11" x2="19" y2="24" stroke="var(--svg-camera)" strokeWidth="1.4" />
            {/* Camera body */}
            <rect
              x="6"
              y="4"
              width="12"
              height="7.5"
              rx="1.5"
              fill="var(--bg-surface-elevated)"
              stroke="var(--svg-camera)"
              strokeWidth="1.3"
            />
            {/* Lens pointing toward sky/basin */}
            <rect
              x="17"
              y="5.5"
              width="4.5"
              height="4.5"
              rx="0.8"
              fill="var(--accent-primary)"
            />
            {/* Field of view subtle beam */}
            <path
              d="M22 7 L46 -6 L46 12 Z"
              fill="var(--accent-primary)"
              opacity="0.12"
            />
          </g>

          {/* Elevation callout on lookout peak */}
          <g className="font-mono-num" fontSize="9.5">
            <rect x="20" y="166" width="116" height="28" rx="3" fill="var(--bg-canvas)" opacity="0.85" stroke="var(--border-strong)" strokeWidth="0.8" />
            <text x="27" y="178" fill="var(--accent-primary)" fontWeight="600">
              展望 {elevation !== null ? `${Math.round(elevation)}m` : '--m'}
            </text>
            <text x="27" y="190" fill="var(--text-secondary)">
              {hour.temp !== null ? `${hour.temp.toFixed(1)}℃` : '--'} / 風{hour.windSpeed !== null ? `${hour.windSpeed.toFixed(1)}m/s` : '--'}
            </text>
          </g>

          {/* Basin / Fog callout at valley floor */}
          <g className="font-mono-num" fontSize="9.5">
            <rect x="218" y="210" width="188" height="32" rx="3" fill="var(--bg-canvas)" opacity="0.86" stroke="var(--border-hairline)" strokeWidth="0.8" />
            <text x="225" y="223" fill="var(--accent-amber)" fontWeight="600">
              {hasBasin ? (spot.basinLabel || '眼下盆地') : '眼下・低層エリア'}
              {basinElevation !== null ? ` (${Math.round(basinElevation)}m)` : ''}
            </text>
            <text x="225" y="236" fill="var(--text-secondary)">
              {hour.basinHumidity !== null
                ? `湿度 ${Math.round(hour.basinHumidity)}% · ΔTd ${hour.basinDeltaTd?.toFixed(1) ?? '-'}℃`
                : `湿度 ${hour.humidity !== null ? `${Math.round(hour.humidity)}%` : '--'} · 下層雲 ${Math.round(cLow)}%`}
            </text>
          </g>
        </svg>
      </div>

      {/* Verdict footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className={`font-semibold ${verdict.tone}`}>{verdict.label}</span>
        {hour.seaOfCloudsFactors.length > 0 && (
          <span className="text-[11px] text-[var(--text-muted)]">
            {hour.seaOfCloudsFactors.slice(0, 2).join(' · ')}
          </span>
        )}
      </div>
    </div>
  );
};
