import React, { useMemo } from 'react';
import type { HourlyAstroWeather, Spot } from '../types/astro';
import { RealMoonPhaseSvg } from './AstroVisuals';

interface SkyCompassSvgProps {
  spot: Spot;
  hour: HourlyAstroWeather;
  isMilkyWayOffSeason: boolean;
}

interface LightDomeZone {
  label: string;
  centerDeg: number;
  spanDeg: number;
}

const DIR_PATTERNS: Array<{ regex: RegExp; deg: number; label: string }> = [
  { regex: /北東/, deg: 45, label: '北東' },
  { regex: /南東|東南/, deg: 135, label: '南東' },
  { regex: /南西|西南/, deg: 225, label: '南西' },
  { regex: /北西|西北/, deg: 315, label: '北西' },
  { regex: /東(?!南|北)/, deg: 90, label: '東' },
  { regex: /南(?!東|西)/, deg: 180, label: '南' },
  { regex: /西(?!南|北)/, deg: 270, label: '西' },
  { regex: /北(?!東|西)/, deg: 0, label: '北' },
];

/**
 * スポットメモの実テキストから光害・街灯のある方角を決定論的に抽出する
 */
function parseLightPollutionDomes(memo: string): LightDomeZone[] {
  if (!memo) return [];
  const clauses = memo.split(/[。、\n]/);
  const found = new Map<number, LightDomeZone>();

  for (const clause of clauses) {
    // Only extract from clauses explicitly mentioning light pollution / city lights / streetlights
    if (!/(光害|街灯|街明かり|市街|夜景|白飛び|都心|関東平野)/.test(clause)) {
      continue;
    }

    // Range pattern like "東〜南東"
    const rangeMatch = clause.match(/(北東|南東|南西|北西|北|東|南|西)[〜～ー-](北東|南東|南西|北西|北|東|南|西)/);
    if (rangeMatch) {
      const d1 = DIR_PATTERNS.find((p) => p.label === rangeMatch[1]);
      const d2 = DIR_PATTERNS.find((p) => p.label === rangeMatch[2]);
      if (d1 && d2) {
        let diff = d2.deg - d1.deg;
        if (diff < -180) diff += 360;
        if (diff > 180) diff -= 360;
        const center = (d1.deg + diff / 2 + 360) % 360;
        const span = Math.max(46, Math.abs(diff) + 28);
        found.set(center, {
          label: `${d1.label}〜${d2.label}`,
          centerDeg: center,
          spanDeg: span,
        });
        continue;
      }
    }

    // Single direction matches in the clause
    for (const p of DIR_PATTERNS) {
      if (p.regex.test(clause)) {
        // Ignore if this specific direction is explicitly described as "暗い"
        if (new RegExp(`${p.label}[^。、]{0,8}暗`).test(clause)) continue;
        if (!found.has(p.deg)) {
          found.set(p.deg, { label: p.label, centerDeg: p.deg, spanDeg: 48 });
        }
      }
    }
  }

  return Array.from(found.values());
}

/**
 * Polar sky projection:
 * North (0°) = top, East (90°) = right, South (180°) = bottom, West (270°) = left
 * alt = 90° -> center (0), alt = 0° -> outer horizon ring (radius R)
 */
function projectSkyPoint(cx: number, cy: number, radius: number, azimuthDeg: number, altitudeDeg: number) {
  const clampedAlt = Math.max(-5, Math.min(90, altitudeDeg));
  const r = radius * (1 - Math.max(0, clampedAlt) / 90);
  const rad = ((azimuthDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function polarToXY(cx: number, cy: number, r: number, degFromNorth: number) {
  const rad = ((degFromNorth - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeHorizonWedge(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  startDeg: number,
  endDeg: number
): string {
  const p1 = polarToXY(cx, cy, outerR, startDeg);
  const p2 = polarToXY(cx, cy, outerR, endDeg);
  const p3 = polarToXY(cx, cy, innerR, endDeg);
  const p4 = polarToXY(cx, cy, innerR, startDeg);
  const largeArc = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
  return [
    `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 1 ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`,
    `L ${p3.x.toFixed(1)} ${p3.y.toFixed(1)}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 0 ${p4.x.toFixed(1)} ${p4.y.toFixed(1)}`,
    'Z',
  ].join(' ');
}

export const SkyCompassSvg: React.FC<SkyCompassSvgProps> = ({
  spot,
  hour,
  isMilkyWayOffSeason,
}) => {
  const lightDomes = useMemo(() => parseLightPollutionDomes(spot.memo), [spot.memo]);

  const cx = 170;
  const cy = 148;
  const R = 104;

  const moonPt = projectSkyPoint(cx, cy, R, hour.moonAzimuth, hour.moonAltitude);
  const corePt = projectSkyPoint(cx, cy, R, hour.galacticAzimuth, hour.galacticAltitude);

  // Build Milky Way arch curve passing through the Galactic Core (stretching ~±65° along galactic plane orientation)
  const mwArchPath = useMemo(() => {
    if (isMilkyWayOffSeason) {
      // Winter Milky Way & Orion seasonal guide band: SE -> S -> Zenith -> NW
      const pStart = projectSkyPoint(cx, cy, R, 132, 14);
      const pMid = projectSkyPoint(cx, cy, R, 185, 48);
      const pEnd = projectSkyPoint(cx, cy, R, 305, 18);
      return `M ${pStart.x.toFixed(1)} ${pStart.y.toFixed(1)} Q ${pMid.x.toFixed(1)} ${pMid.y.toFixed(1)} ${pEnd.x.toFixed(1)} ${pEnd.y.toFixed(1)}`;
    }
    if (hour.galacticAltitude < -8) return null;
    const pStart = projectSkyPoint(cx, cy, R, (hour.galacticAzimuth - 38 + 360) % 360, Math.max(4, hour.galacticAltitude - 4));
    const pMid = projectSkyPoint(cx, cy, R, hour.galacticAzimuth, Math.min(82, hour.galacticAltitude + 18));
    const pEnd = projectSkyPoint(cx, cy, R, (hour.galacticAzimuth + 62) % 360, Math.min(78, Math.max(20, hour.galacticAltitude + 35)));
    return `M ${pStart.x.toFixed(1)} ${pStart.y.toFixed(1)} Q ${pMid.x.toFixed(1)} ${pMid.y.toFixed(1)} ${pEnd.x.toFixed(1)} ${pEnd.y.toFixed(1)}`;
  }, [isMilkyWayOffSeason, hour.galacticAzimuth, hour.galacticAltitude]);

  // Wind arrow placed on outer rim showing where wind blows FROM -> INTO the circle
  const windDeg = hour.windDirection;
  const windOuter = windDeg !== null ? polarToXY(cx, cy, R + 24, windDeg) : null;
  const windInner = windDeg !== null ? polarToXY(cx, cy, R + 6, windDeg) : null;

  return (
    <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] rounded-md p-3.5 sm:p-4 flex flex-col justify-between space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            360° 星空コンパス＆光害ドーム図
          </h3>
          <p className="text-[11px] text-[var(--text-secondary)] font-mono-num">
            {hour.displayHour} · 銀河 {hour.galacticCompass}({Math.round(hour.galacticAzimuth)}°/高度{hour.galacticAltitude.toFixed(0)}°) · 月 {hour.moonAltitude.toFixed(0)}°
          </p>
        </div>

        <span className="text-[11px] font-mono-num text-[var(--text-muted)]">
          風 {hour.windSpeed !== null ? `${hour.windSpeed.toFixed(1)}m/s(${hour.windDirLabel})` : '--'}
        </span>
      </div>

      {/* Compass SVG */}
      <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] overflow-hidden">
        <svg
          viewBox="0 0 340 292"
          className="w-full max-w-[360px] mx-auto h-auto block select-none"
          role="img"
          aria-label={`${spot.name}の${hour.displayHour}時点の360度星空コンパス図`}
        >
          <defs>
            <radialGradient id="compassSkyDome" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="var(--svg-sky-top)" />
              <stop offset="82%" stopColor="var(--svg-sky-bottom)" />
              <stop offset="100%" stopColor="var(--svg-mountain-near)" />
            </radialGradient>
            <marker
              id="windArrowHead"
              markerWidth="6"
              markerHeight="6"
              refX="4"
              refY="3"
              orient="auto"
            >
              <path d="M0,0 L6,3 L0,6 Z" fill="var(--accent-emerald)" />
            </marker>
          </defs>

          {/* Sky Dome Base */}
          <circle
            cx={cx}
            cy={cy}
            r={R}
            fill="url(#compassSkyDome)"
            stroke="var(--border-strong)"
            strokeWidth="1.2"
          />

          {/* Light Pollution Glow Domes parsed from spot.memo */}
          {lightDomes.map((dome, idx) => (
            <path
              key={`dome-${idx}`}
              d={describeHorizonWedge(
                cx,
                cy,
                R,
                R - 24,
                dome.centerDeg - dome.spanDeg / 2,
                dome.centerDeg + dome.spanDeg / 2
              )}
              fill="var(--svg-light-dome)"
              opacity="0.24"
            />
          ))}

          {/* Altitude rings (60°, 30°) + Crosshair */}
          <circle
            cx={cx}
            cy={cy}
            r={R * (2 / 3)}
            fill="none"
            stroke="var(--chart-grid)"
            strokeWidth="0.9"
            strokeDasharray="3 3"
          />
          <circle
            cx={cx}
            cy={cy}
            r={R * (1 / 3)}
            fill="none"
            stroke="var(--chart-grid)"
            strokeWidth="0.9"
            strokeDasharray="3 3"
          />
          <line x1={cx - R} y1={cy} x2={cx + R} y2={cy} stroke="var(--chart-grid)" strokeWidth="0.8" />
          <line x1={cx} y1={cy - R} x2={cx} y2={cy + R} stroke="var(--chart-grid)" strokeWidth="0.8" />
          {/* Zenith crosshair */}
          <circle cx={cx} cy={cy} r="2" fill="var(--text-muted)" />

          {/* Subtle circular mountain horizon ring */}
          <circle
            cx={cx}
            cy={cy}
            r={R - 2}
            fill="none"
            stroke="var(--svg-mountain-ridge)"
            strokeWidth="1"
            strokeDasharray="6 3"
            opacity="0.6"
          />

          {/* Milky Way Band / Winter Guide */}
          {mwArchPath && (
            <g>
              <path
                d={mwArchPath}
                fill="none"
                stroke={isMilkyWayOffSeason ? 'var(--svg-winter-mw)' : 'var(--svg-mw-band)'}
                strokeWidth={isMilkyWayOffSeason ? '8' : '11'}
                strokeLinecap="round"
                opacity="0.16"
              />
              <path
                d={mwArchPath}
                fill="none"
                stroke={isMilkyWayOffSeason ? 'var(--svg-winter-mw)' : 'var(--svg-mw-core)'}
                strokeWidth="1.6"
                strokeDasharray={isMilkyWayOffSeason ? '4 4' : '2 3'}
                opacity="0.85"
              />
            </g>
          )}

          {/* Galactic Core marker (when not off-season and near/above horizon) */}
          {!isMilkyWayOffSeason && hour.galacticAltitude >= -5 && (
            <g>
              <circle
                cx={corePt.x}
                cy={corePt.y}
                r="8"
                fill="var(--svg-mw-core)"
                opacity="0.22"
              />
              <circle
                cx={corePt.x}
                cy={corePt.y}
                r="4"
                fill="var(--svg-mw-core)"
                stroke="var(--bg-canvas)"
                strokeWidth="1"
              />
              <text
                x={corePt.x + 8}
                y={corePt.y + 3}
                fontSize="9"
                fontWeight="600"
                fill="var(--accent-primary)"
              >
                銀河中心
              </text>
            </g>
          )}

          {/* Off-season winter label */}
          {isMilkyWayOffSeason && (
            <text
              x={cx}
              y={cy + 34}
              textAnchor="middle"
              fontSize="9"
              fill="var(--text-secondary)"
            >
              冬の天の川・オリオン座帯
            </text>
          )}

          {/* Moon position */}
          {hour.moonAltitude > 0 ? (
            <g transform={`translate(${moonPt.x - 9}, ${moonPt.y - 9})`}>
              <RealMoonPhaseSvg
                moonAge={hour.moonAge}
                illumination={hour.moonIllumination}
                size={18}
              />
            </g>
          ) : (
            <g>
              <circle
                cx={moonPt.x}
                cy={moonPt.y}
                r="4"
                fill="none"
                stroke="var(--accent-amber)"
                strokeWidth="1.2"
                strokeDasharray="2 2"
                opacity="0.65"
              />
              <text
                x={moonPt.x}
                y={moonPt.y + 12}
                textAnchor="middle"
                fontSize="8"
                fill="var(--text-muted)"
              >
                月(没)
              </text>
            </g>
          )}

          {/* Wind direction vector arrow */}
          {windOuter && windInner && (hour.windSpeed ?? 0) > 0.2 && (
            <line
              x1={windOuter.x}
              y1={windOuter.y}
              x2={windInner.x}
              y2={windInner.y}
              stroke="var(--accent-emerald)"
              strokeWidth="2.2"
              markerEnd="url(#windArrowHead)"
            />
          )}

          {/* Cardinal & Intercardinal Compass Labels */}
          <g className="font-mono-num" fontWeight="600">
            <text x={cx} y={cy - R - 10} textAnchor="middle" fontSize="11" fill="var(--text-primary)">
              北 N
            </text>
            <text x={cx} y={cy + R + 17} textAnchor="middle" fontSize="11" fill="var(--accent-primary)">
              南 S
            </text>
            <text x={cx + R + 10} y={cy + 4} textAnchor="start" fontSize="11" fill="var(--text-primary)">
              東 E
            </text>
            <text x={cx - R - 10} y={cy + 4} textAnchor="end" fontSize="11" fill="var(--text-primary)">
              西 W
            </text>
            {/* Intercardinals */}
            <text x={cx + R * 0.78 + 8} y={cy - R * 0.78} textAnchor="start" fontSize="8.5" fill="var(--text-muted)">
              北東
            </text>
            <text x={cx + R * 0.78 + 8} y={cy + R * 0.78 + 6} textAnchor="start" fontSize="8.5" fill="var(--text-muted)">
              南東
            </text>
            <text x={cx - R * 0.78 - 8} y={cy + R * 0.78 + 6} textAnchor="end" fontSize="8.5" fill="var(--text-muted)">
              南西
            </text>
            <text x={cx - R * 0.78 - 8} y={cy - R * 0.78} textAnchor="end" fontSize="8.5" fill="var(--text-muted)">
              北西
            </text>
          </g>

          {/* Altitude scale subtle labels */}
          <g className="font-mono-num" fontSize="8" fill="var(--text-muted)">
            <text x={cx + 3} y={cy - R * (1 / 3) + 9}>60°</text>
            <text x={cx + 3} y={cy - R * (2 / 3) + 9}>30°</text>
          </g>
        </svg>
      </div>

      {/* Compass Legend & Light Pollution Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-[var(--svg-mw-core)]" />
            {isMilkyWayOffSeason ? '冬の天の川帯' : '銀河中心'}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block w-2.5 h-2.5 rounded-sm bg-[var(--svg-light-dome)] opacity-60" />
            光害ドーム
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block w-2.5 h-0.5 bg-[var(--accent-emerald)]" />
            風向
          </span>
        </div>

        <span className="text-[var(--accent-amber)] font-medium">
          {lightDomes.length > 0
            ? `光害注意: ${lightDomes.map((d) => d.label).join('・')}方面`
            : '光害方角の特記なし'}
        </span>
      </div>
    </div>
  );
};
