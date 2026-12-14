import React from 'react';
import type { HourlyAstroWeather } from '../types/astro';

interface NightTimelineChartProps {
  hours: HourlyAstroWeather[];
  activeIndex: number;
  onSelectIndex: (index: number) => void;
}

export const NightTimelineChart: React.FC<NightTimelineChartProps> = ({
  hours,
  activeIndex,
  onSelectIndex,
}) => {
  if (hours.length === 0) return null;

  // Compact responsive coordinate system that fits 100% of iPhone viewport width with zero horizontal overflow
  const width = 680;
  const height = 258;
  const padLeft = 36;
  const padRight = 38;
  const padTop = 20;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const xFor = (i: number) =>
    padLeft + (hours.length > 1 ? (i / (hours.length - 1)) * plotW : plotW / 2);

  // Left Y-axis: Altitude from -30° to +75°
  const minAlt = -30;
  const maxAlt = 75;
  const yForAlt = (alt: number) => {
    const clamped = Math.max(minAlt, Math.min(maxAlt, alt));
    const ratio = (clamped - minAlt) / (maxAlt - minAlt);
    return padTop + plotH * (1 - ratio);
  };

  // Right Y-axis: Cloud cover 0% to 100%
  const yForCloud = (pct: number) => {
    const clamped = Math.max(0, Math.min(100, pct));
    return padTop + plotH * (1 - clamped / 100);
  };

  const horizonY = yForAlt(0);
  const baseBottomY = padTop + plotH;

  // Mountain ridge silhouette along the 0° horizon line
  const mountainHorizonPath = [
    `M ${padLeft} ${baseBottomY}`,
    `L ${padLeft} ${(horizonY + 8).toFixed(1)}`,
    `L ${(padLeft + plotW * 0.1).toFixed(1)} ${(horizonY - 5).toFixed(1)}`,
    `L ${(padLeft + plotW * 0.22).toFixed(1)} ${(horizonY + 4).toFixed(1)}`,
    `L ${(padLeft + plotW * 0.36).toFixed(1)} ${(horizonY - 8).toFixed(1)}`,
    `L ${(padLeft + plotW * 0.52).toFixed(1)} ${(horizonY + 2).toFixed(1)}`,
    `L ${(padLeft + plotW * 0.68).toFixed(1)} ${(horizonY - 6).toFixed(1)}`,
    `L ${(padLeft + plotW * 0.84).toFixed(1)} ${(horizonY + 3).toFixed(1)}`,
    `L ${(padLeft + plotW).toFixed(1)} ${(horizonY - 3).toFixed(1)}`,
    `L ${(padLeft + plotW).toFixed(1)} ${baseBottomY}`,
    'Z',
  ].join(' ');

  const mwPoints = hours
    .map((h, i) => `${xFor(i).toFixed(1)},${yForAlt(h.galacticAltitude).toFixed(1)}`)
    .join(' ');
  const moonPoints = hours
    .map((h, i) => `${xFor(i).toFixed(1)},${yForAlt(h.moonAltitude).toFixed(1)}`)
    .join(' ');

  const slotStep = hours.length > 1 ? plotW / (hours.length - 1) : plotW;
  const barW = Math.max(10, Math.min(22, slotStep * 0.5));
  const active = hours[activeIndex] ?? hours[0];

  return (
    <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] rounded-md p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div>
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            高度・3層雲量タイムライン（18:00〜翌09:00）
          </h3>
          <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
            全時間帯を1画面表示 · タップで断面図・コンパス・詳細行と連動
          </p>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1">
            <span className="inline-block w-3 h-0.5 bg-[var(--chart-mw)]" />
            銀河中心
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block w-3 h-0.5 border-t-2 border-dashed border-[var(--chart-moon)]" />
            月高度
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block w-2.5 h-2.5 bg-[var(--chart-cloud-low)]" />
            下層
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block w-2.5 h-2.5 bg-[var(--chart-cloud-mid)]" />
            中層
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block w-2.5 h-2.5 bg-[var(--chart-cloud-high)]" />
            上層
          </span>
        </div>
      </div>

      {/* Live HUD strip */}
      {active && (
        <div className="mb-2.5 px-2.5 py-1.5 rounded bg-[var(--bg-canvas)] border border-[var(--border-hairline)] flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono-num">
          <span className="font-bold text-[var(--accent-primary)]">{active.displayHour}</span>
          <span className="text-[var(--text-primary)]">
            星空 <span className="font-semibold">{active.starScore}</span>
          </span>
          {active.seaOfCloudsScore !== null && (
            <span className="text-[var(--accent-amber)]">
              雲海 <span className="font-semibold">{active.seaOfCloudsScore}</span>
            </span>
          )}
          <span className="text-[var(--text-secondary)]">
            銀河 {active.galacticAltitude.toFixed(1)}°({active.galacticCompass})
          </span>
          <span className="text-[var(--text-secondary)]">
            雲 下{active.cloudLow ?? '-'}/中{active.cloudMid ?? '-'}/上{active.cloudHigh ?? '-'}%
          </span>
          <span className="text-[var(--text-secondary)]">
            ΔTd {active.dewAlert.deltaTd !== null ? `${active.dewAlert.deltaTd.toFixed(1)}℃` : '--'} · 風 {active.windSpeed !== null ? `${active.windSpeed.toFixed(1)}m/s` : '--'}
          </span>
        </div>
      )}

      {/* 100% viewport-fit SVG without horizontal clipping on iPhone */}
      <div className="w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto block select-none cursor-crosshair"
          role="img"
          aria-label="18時から翌9時までの銀河中心高度・月高度・3層雲量推移チャート"
        >
          {/* Background zone highlights: Dark Window & Sea of Clouds 04-08h */}
          {hours.map((h, i) => {
            const cx = xFor(i);
            const left = i === 0 ? padLeft : cx - slotStep / 2;
            const right = i === hours.length - 1 ? padLeft + plotW : cx + slotStep / 2;
            const rectW = Math.max(0, right - left);
            return (
              <g key={`band-${h.isoTime}`}>
                {h.isDarkWindow && (
                  <rect
                    x={left}
                    y={padTop}
                    width={rectW}
                    height={plotH}
                    fill="var(--chart-dark-band)"
                  />
                )}
                {h.hour >= 4 && h.hour <= 8 && (
                  <rect
                    x={left}
                    y={padTop}
                    width={rectW}
                    height={plotH}
                    fill="var(--chart-soc-band)"
                  />
                )}
              </g>
            );
          })}

          {/* Mountain ridge silhouette along 0° horizon */}
          <path d={mountainHorizonPath} fill="var(--svg-mountain-near)" opacity="0.72" />

          {/* Horizontal altitude grid lines */}
          {[-20, 0, 10, 30, 60].map((alt) => {
            const y = yForAlt(alt);
            const isHorizon = alt === 0;
            const isIdealCore = alt === 10;
            return (
              <g key={`alt-grid-${alt}`}>
                <line
                  x1={padLeft}
                  x2={padLeft + plotW}
                  y1={y}
                  y2={y}
                  stroke={isHorizon ? 'var(--svg-mountain-ridge)' : 'var(--chart-grid)'}
                  strokeWidth={isHorizon ? 1.4 : 0.9}
                  strokeDasharray={isIdealCore ? '4 3' : undefined}
                />
                <text
                  x={padLeft - 5}
                  y={y + 3.5}
                  textAnchor="end"
                  fontSize="11"
                  fill={isHorizon || isIdealCore ? 'var(--text-secondary)' : 'var(--text-muted)'}
                  className="font-mono-num"
                >
                  {alt}°
                </text>
              </g>
            );
          })}

          {/* Right Y-axis cloud % ticks */}
          {[0, 50, 100].map((pct) => {
            const y = yForCloud(pct);
            return (
              <text
                key={`cloud-axis-${pct}`}
                x={padLeft + plotW + 5}
                y={y + 3.5}
                textAnchor="start"
                fontSize="11"
                fill="var(--text-muted)"
                className="font-mono-num"
              >
                {pct}%
              </text>
            );
          })}

          {/* Distinct 3-Tier Stacked Cloud Bars (Low bottom / Mid middle / High top, normalized into 0-100% scale) */}
          {hours.map((h, i) => {
            const cx = xFor(i);
            const cLow = Math.max(0, h.cloudLow ?? 0);
            const cMid = Math.max(0, h.cloudMid ?? 0);
            const cHigh = Math.max(0, h.cloudHigh ?? 0);
            const sum = cLow + cMid + cHigh;
            const totalCap = Math.min(100, Math.max(h.cloudTotal ?? 0, Math.max(cLow, cMid, cHigh)));
            const totalHeightPx = (totalCap / 100) * plotH;

            if (totalHeightPx <= 1) return null;

            const lowH = sum > 0 ? (cLow / sum) * totalHeightPx : 0;
            const midH = sum > 0 ? (cMid / sum) * totalHeightPx : 0;
            const highH = sum > 0 ? (cHigh / sum) * totalHeightPx : totalHeightPx;

            const yLow = baseBottomY - lowH;
            const yMid = yLow - midH;
            const yHigh = yMid - highH;

            return (
              <g key={`cloud-stack-${h.isoTime}`}>
                {lowH > 0.5 && (
                  <rect
                    x={cx - barW / 2}
                    y={yLow}
                    width={barW}
                    height={lowH}
                    fill="var(--chart-cloud-low)"
                  />
                )}
                {midH > 0.5 && (
                  <rect
                    x={cx - barW / 2}
                    y={yMid}
                    width={barW}
                    height={midH}
                    fill="var(--chart-cloud-mid)"
                  />
                )}
                {highH > 0.5 && (
                  <rect
                    x={cx - barW / 2}
                    y={yHigh}
                    width={barW}
                    height={highH}
                    fill="var(--chart-cloud-high)"
                    rx="1"
                  />
                )}
              </g>
            );
          })}

          {/* Moon altitude curve (dashed) */}
          <polyline
            fill="none"
            stroke="var(--chart-moon)"
            strokeWidth="2"
            strokeDasharray="5 4"
            points={moonPoints}
          />

          {/* Galactic Core altitude curve (solid primary) */}
          <polyline
            fill="none"
            stroke="var(--chart-mw)"
            strokeWidth="2.6"
            points={mwPoints}
          />

          {/* Interactive vertical cursor, points, and full 18..09 X-axis labels */}
          {hours.map((h, i) => {
            const cx = xFor(i);
            const cyMw = yForAlt(h.galacticAltitude);
            const isSelected = activeIndex === i;

            return (
              <g key={`pt-${h.isoTime}`}>
                {isSelected && (
                  <line
                    x1={cx}
                    x2={cx}
                    y1={padTop}
                    y2={baseBottomY}
                    stroke="var(--accent-primary)"
                    strokeWidth="1.3"
                    strokeDasharray="2 2"
                  />
                )}
                {(h.isMilkyWayPrimeBadge || isSelected) && (
                  <circle
                    cx={cx}
                    cy={cyMw}
                    r={isSelected ? 5 : 3.5}
                    fill={h.isMilkyWayPrimeBadge ? 'var(--accent-primary)' : 'var(--bg-canvas)'}
                    stroke="var(--accent-primary)"
                    strokeWidth="1.8"
                  />
                )}
                <text
                  x={cx}
                  y={height - 10}
                  textAnchor="middle"
                  fontSize="11.5"
                  fill={isSelected ? 'var(--accent-primary)' : 'var(--text-secondary)'}
                  fontWeight={isSelected ? 700 : 500}
                  className="font-mono-num"
                >
                  {h.displayHour.slice(0, 2)}
                </text>
                <rect
                  x={cx - slotStep / 2}
                  y={padTop}
                  width={slotStep}
                  height={plotH + 26}
                  fill="transparent"
                  onMouseEnter={() => onSelectIndex(i)}
                  onClick={() => onSelectIndex(i)}
                />
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};
