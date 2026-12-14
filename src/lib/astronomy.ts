import * as Astronomy from 'astronomy-engine';
import type {
  CalendarRank,
  MilkyWayCompositionType,
  MonthlyCalendarDay,
} from '../types/astro';

// Sagittarius A* (Galactic Center J2000): RA in hours [0, 24), Dec in degrees [-90, 90]
export const GALACTIC_CORE_RA_HOURS = 17.7611;
export const GALACTIC_CORE_DEC_DEG = -29.0078;

const COMPASS_16 = [
  '北', '北北東', '北東', '東北東',
  '東', '東南東', '南東', '南南東',
  '南', '南南西', '南西', '西南西',
  '西', '西北西', '北西', '北北西',
] as const;

export function azimuthToCompass(azDeg: number): string {
  const normalized = ((azDeg % 360) + 360) % 360;
  const idx = Math.round(normalized / 22.5) % 16;
  return COMPASS_16[idx];
}

export function parseJstIsoToDate(jstIso: string): Date {
  // jstIso is like "2026-12-12T18:00"
  const normalized = jstIso.length === 16 ? `${jstIso}:00+09:00` : `${jstIso}+09:00`;
  return new Date(normalized);
}

export function makeJstDate(year: number, month: number, day: number, hour = 0, minute = 0): Date {
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  return new Date(`${y}-${m}-${d}T${hh}:${mm}:00+09:00`);
}

export function formatJstTime(date: Date): string {
  const jstMs = date.getTime() + 9 * 3600 * 1000;
  const jst = new Date(jstMs);
  const hh = String(jst.getUTCHours()).padStart(2, '0');
  const mm = String(jst.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function getJstDateKey(date: Date): string {
  const jstMs = date.getTime() + 9 * 3600 * 1000;
  const jst = new Date(jstMs);
  const y = jst.getUTCFullYear();
  const m = String(jst.getUTCMonth() + 1).padStart(2, '0');
  const d = String(jst.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getJstNow(): { year: number; month: number; day: number; dateKey: string } {
  const jstMs = Date.now() + 9 * 3600 * 1000;
  const jst = new Date(jstMs);
  const year = jst.getUTCFullYear();
  const month = jst.getUTCMonth() + 1;
  const day = jst.getUTCDate();
  return {
    year,
    month,
    day,
    dateKey: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
  };
}

export function getDayOfWeekJst(dateKey: string): number {
  // dateKey: "YYYY-MM-DD"
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function formatShortJapaneseDate(dateKey: string): string {
  const [, m, d] = dateKey.split('-').map(Number);
  const dow = ['日', '月', '火', '水', '木', '金', '土'][getDayOfWeekJst(dateKey)];
  return `${m}/${d}(${dow})`;
}

export function classifyMilkyWayComposition(
  altitude: number,
  azimuth: number
): { type: MilkyWayCompositionType; label: string } {
  if (altitude < 5) {
    return {
      type: 'below_horizon',
      label: '銀河中心部は地平線下／超低空',
    };
  }
  // 方位角110°〜165° かつ 高度5°〜18°：「昇り天の川（南東・横アーチ構図）」
  if (azimuth >= 110 && azimuth <= 165 && altitude >= 5 && altitude <= 18) {
    return {
      type: 'rising',
      label: '昇り天の川（南東・横アーチ構図）',
    };
  }
  // 方位角165°〜195° または 高度18°以上：「南中ピーク（南・最も濃く高い好機）」
  if ((azimuth > 165 && azimuth <= 195) || altitude > 18) {
    return {
      type: 'culmination',
      label: '南中ピーク（南・最も濃く高い好機）',
    };
  }
  // 方位角195°〜245° かつ 高度5°〜20°：「立ち上がり天の川（南西・垂直構図）」
  if (azimuth > 195 && azimuth <= 245 && altitude >= 5 && altitude <= 20) {
    return {
      type: 'standing',
      label: '立ち上がり天の川（南西・垂直構図）',
    };
  }
  return {
    type: 'visible_other',
    label: `銀河中心部（${azimuthToCompass(azimuth)}・高度${altitude.toFixed(0)}°）`,
  };
}

export function computeMoonAgeDays(date: Date): number {
  const prevNewMoon = Astronomy.SearchMoonPhase(0, date, -31);
  if (prevNewMoon) {
    const diffDays = (date.getTime() - prevNewMoon.date.getTime()) / (1000 * 60 * 60 * 24);
    if (diffDays >= 0 && diffDays < 30.5) {
      return Math.round(diffDays * 10) / 10;
    }
  }
  const phaseDeg = Astronomy.MoonPhase(date);
  return Math.round(((phaseDeg / 360) * 29.530588) * 10) / 10;
}

export interface InstantAstroMetrics {
  sunAltitude: number;
  isAstronomicalNight: boolean;
  moonAltitude: number;
  moonAzimuth: number;
  moonIllumination: number;
  moonAge: number;
  isDarkWindow: boolean;
  galacticAltitude: number;
  galacticAzimuth: number;
  galacticCompass: string;
  isMilkyWayCoreTime: boolean;
  isMilkyWayCoreIdeal: boolean;
  compositionType: MilkyWayCompositionType;
  compositionLabel: string;
}

export function computeInstantAstro(
  date: Date,
  observer: Astronomy.Observer
): InstantAstroMetrics {
  // Sun horizontal coordinates
  const sunEq = Astronomy.Equator(Astronomy.Body.Sun, date, observer, true, true);
  const sunHor = Astronomy.Horizon(date, observer, sunEq.ra, sunEq.dec, 'normal');

  // Moon horizontal coordinates & illumination
  const moonEq = Astronomy.Equator(Astronomy.Body.Moon, date, observer, true, true);
  const moonHor = Astronomy.Horizon(date, observer, moonEq.ra, moonEq.dec, 'normal');
  const moonIllumInfo = Astronomy.Illumination(Astronomy.Body.Moon, date);
  const moonIllumination = Math.round(moonIllumInfo.phase_fraction * 1000) / 10;
  const moonAge = computeMoonAgeDays(date);

  const isAstronomicalNight = sunHor.altitude <= -18;
  const isDarkWindow = isAstronomicalNight && (moonHor.altitude <= 0 || moonIllumination <= 15);

  // Galactic Center (Sagittarius A*) using exact J2000 RA (hours) & Dec (degrees)
  const galacticHor = Astronomy.Horizon(
    date,
    observer,
    GALACTIC_CORE_RA_HOURS,
    GALACTIC_CORE_DEC_DEG,
    'normal'
  );

  const isMilkyWayCoreTime = isDarkWindow && galacticHor.altitude >= 5;
  const isMilkyWayCoreIdeal = isDarkWindow && galacticHor.altitude >= 10;
  const comp = classifyMilkyWayComposition(galacticHor.altitude, galacticHor.azimuth);

  return {
    sunAltitude: Math.round(sunHor.altitude * 10) / 10,
    isAstronomicalNight,
    moonAltitude: Math.round(moonHor.altitude * 10) / 10,
    moonAzimuth: Math.round(moonHor.azimuth * 10) / 10,
    moonIllumination,
    moonAge,
    isDarkWindow,
    galacticAltitude: Math.round(galacticHor.altitude * 10) / 10,
    galacticAzimuth: Math.round(galacticHor.azimuth * 10) / 10,
    galacticCompass: azimuthToCompass(galacticHor.azimuth),
    isMilkyWayCoreTime,
    isMilkyWayCoreIdeal,
    compositionType: comp.type,
    compositionLabel: comp.label,
  };
}

export function computeNightMoonRiseSet(
  eveningDateKey: string,
  observer: Astronomy.Observer
): { moonriseLabel: string; moonsetLabel: string } {
  const [y, m, d] = eveningDateKey.split('-').map(Number);
  // Window from 15:00 evening to 09:00 next morning (18 hours = 0.75 days)
  const start = makeJstDate(y, m, d, 15, 0);
  const rise = Astronomy.SearchRiseSet(Astronomy.Body.Moon, observer, +1, start, 0.85);
  const set = Astronomy.SearchRiseSet(Astronomy.Body.Moon, observer, -1, start, 0.85);

  return {
    moonriseLabel: rise ? formatJstTime(rise.date) : 'なし',
    moonsetLabel: set ? formatJstTime(set.date) : 'なし',
  };
}

export function formatHourRange(hours: number[]): string {
  if (hours.length === 0) return 'なし';
  const fmt = (h: number) => `${String(h % 24).padStart(2, '0')}:00`;
  const start = hours[0];
  const end = (hours[hours.length - 1] + 1) % 24;
  return `${fmt(start)}〜${fmt(end)}`;
}

// Memoized per-month offline astronomy calendar calculator (never blocks UI with 365-day bulk computation)
const monthlyCalendarCache = new Map<string, MonthlyCalendarDay[]>();

export function computeMonthlyAstroCalendar(
  lat: number,
  lon: number,
  elevation: number,
  year: number,
  month: number // 1..12
): MonthlyCalendarDay[] {
  const cacheKey = `${lat.toFixed(4)}_${lon.toFixed(4)}_${Math.round(elevation)}_${year}_${month}`;
  const cached = monthlyCalendarCache.get(cacheKey);
  if (cached) return cached;

  const observer = new Astronomy.Observer(lat, lon, elevation);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const result: MonthlyCalendarDay[] = [];

  for (let day = 1; day <= daysInMonth; day++) {
    const dateKey = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const dayOfWeek = getDayOfWeekJst(dateKey);
    const isFriOrSat = dayOfWeek === 5 || dayOfWeek === 6;

    // Reference midnight (00:00 of the night) for moon age & illumination
    const midnightDate = makeJstDate(year, month, day, 23, 0);
    const moonAge = computeMoonAgeDays(midnightDate);
    const moonIllum = Math.round(Astronomy.Illumination(Astronomy.Body.Moon, midnightDate).phase_fraction * 1000) / 10;
    const { moonriseLabel, moonsetLabel } = computeNightMoonRiseSet(dateKey, observer);

    // Scan 18:00..06:00 at 30-minute resolution for high-accuracy dark window & Milky Way core windows
    let darkHalfHours = 0;
    let mw10HalfHours = 0;
    let mw5HalfHours = 0;
    let firstDarkLabel: string | null = null;
    let lastDarkLabel: string | null = null;
    let firstMw10Label: string | null = null;
    let lastMw10Label: string | null = null;
    let peakCoreAlt = -90;
    let peakCoreAz = 0;
    let peakCoreTime: string | null = null;

    const startMs = makeJstDate(year, month, day, 18, 0).getTime();

    for (let step = 0; step <= 24; step++) {
      const t = new Date(startMs + step * 30 * 60 * 1000);
      const sunEq = Astronomy.Equator(Astronomy.Body.Sun, t, observer, true, true);
      const sunHor = Astronomy.Horizon(t, observer, sunEq.ra, sunEq.dec, 'normal');
      if (sunHor.altitude > -18) continue;

      const moonEq = Astronomy.Equator(Astronomy.Body.Moon, t, observer, true, true);
      const moonHor = Astronomy.Horizon(t, observer, moonEq.ra, moonEq.dec, 'normal');
      const isDark = moonHor.altitude <= 0 || moonIllum <= 15;
      if (!isDark) continue;

      const label = formatJstTime(t);
      darkHalfHours++;
      if (!firstDarkLabel) firstDarkLabel = label;
      lastDarkLabel = label;

      const galHor = Astronomy.Horizon(t, observer, GALACTIC_CORE_RA_HOURS, GALACTIC_CORE_DEC_DEG, 'normal');
      if (galHor.altitude > peakCoreAlt) {
        peakCoreAlt = Math.round(galHor.altitude * 10) / 10;
        peakCoreAz = Math.round(galHor.azimuth * 10) / 10;
        peakCoreTime = label;
      }
      if (galHor.altitude >= 5) {
        mw5HalfHours++;
      }
      if (galHor.altitude >= 10) {
        mw10HalfHours++;
        if (!firstMw10Label) firstMw10Label = label;
        lastMw10Label = label;
      }
    }

    const darkWindowHours = Math.round((darkHalfHours / 2) * 10) / 10;
    const milkyWayCore10Hours = Math.round((mw10HalfHours / 2) * 10) / 10;
    const milkyWayCore5Hours = Math.round((mw5HalfHours / 2) * 10) / 10;
    const isOffSeason = mw5HalfHours === 0 && darkHalfHours > 0;

    let seasonNote: string;
    if (isOffSeason) {
      seasonNote = '中心部オフシーズン（頭上の淡い『冬の天の川』・オリオン座方面の星景期）';
    } else if (milkyWayCore10Hours >= 2.5) {
      seasonNote = `天の川コア最盛期（ピーク ${peakCoreTime ?? '--'} / 高度${peakCoreAlt}°・${azimuthToCompass(peakCoreAz)}）`;
    } else if (milkyWayCore5Hours > 0) {
      seasonNote = `天の川コア撮影可（ピーク ${peakCoreTime ?? '--'} / 高度${peakCoreAlt}°・${azimuthToCompass(peakCoreAz)}）`;
    } else {
      seasonNote = '月明かりが強く暗夜時間が限定的';
    }

    // Shooting suitability rank (S/A/B/C)
    let generalRank: CalendarRank;
    if (!isOffSeason) {
      if (milkyWayCore10Hours >= 2.5 && darkWindowHours >= 4.5) {
        generalRank = 'S';
      } else if (milkyWayCore10Hours >= 1.0 && darkWindowHours >= 3.0) {
        generalRank = 'A';
      } else if (milkyWayCore5Hours >= 0.5 || darkWindowHours >= 2.5) {
        generalRank = 'B';
      } else {
        generalRank = 'C';
      }
    } else {
      // Off-season (Nov–Jan): rank by pure dark window length for Winter Milky Way & Orion astrophotography
      if (darkWindowHours >= 8.0) {
        generalRank = 'A';
      } else if (darkWindowHours >= 5.0) {
        generalRank = 'B';
      } else {
        generalRank = 'C';
      }
    }

    result.push({
      dateKey,
      day,
      dayOfWeek,
      isFriOrSat,
      moonAge,
      moonIllumination: moonIllum,
      moonriseLabel,
      moonsetLabel,
      darkWindowHours,
      darkWindowRange: firstDarkLabel && lastDarkLabel ? `${firstDarkLabel}〜${lastDarkLabel}` : 'なし',
      milkyWayCore10Hours,
      milkyWayCore10Range: firstMw10Label && lastMw10Label ? `${firstMw10Label}〜${lastMw10Label}` : 'なし',
      milkyWayCore5Hours,
      peakCoreAlt: peakCoreAlt > -90 ? peakCoreAlt : -90,
      peakCoreAz,
      peakCoreTime,
      seasonNote,
      isOffSeason,
      weekendRank: isFriOrSat ? generalRank : null,
      generalRank,
    });
  }

  monthlyCalendarCache.set(cacheKey, result);
  return result;
}
