import * as Astronomy from 'astronomy-engine';
import type {
  ColdAlert,
  ColdLevel,
  DewAlert,
  DewLevel,
  HourlyAstroWeather,
  NightForecastSummary,
  Spot,
  SpotWeatherBundle,
  WindAlert,
  WindLevel,
} from '../types/astro';
import {
  azimuthToCompass,
  computeInstantAstro,
  computeNightMoonRiseSet,
  formatShortJapaneseDate,
  getDayOfWeekJst,
  parseJstIsoToDate,
} from './astronomy';

const HEATER_WATTS = 7.5; // 5V / 1.5A USB lens heater standard

function clampScore(val: number): number {
  return Math.max(0, Math.min(100, Math.round(val)));
}

export function evaluateDewAlert(
  temp: number | null,
  dewPoint: number | null,
  humidity: number | null,
  cloudTotal: number | null
): DewAlert {
  const deltaTd =
    temp !== null && dewPoint !== null ? Math.round((temp - dewPoint) * 10) / 10 : null;

  if ((deltaTd !== null && deltaTd <= 2.0) || (humidity !== null && humidity >= 90)) {
    return {
      level: 'danger',
      deltaTd,
      shortLabel: '結露危険（ヒーター強）',
      detail: '結露危険（レンズヒーター【強】必須・機材水濡れ注意）',
    };
  }

  if (
    deltaTd !== null &&
    deltaTd > 2.0 &&
    deltaTd <= 4.5 &&
    (cloudTotal === null || cloudTotal <= 40)
  ) {
    return {
      level: 'caution',
      deltaTd,
      shortLabel: '前玉結露警戒（予熱）',
      detail: '前玉結露警戒（放射冷却あり・撮影30分前からヒーター【弱〜中】予熱推奨）',
    };
  }

  return {
    level: 'low',
    deltaTd,
    shortLabel: '結露リスク低',
    detail: '結露リスク低',
  };
}

export function evaluateWindAlert(windSpeed: number | null): WindAlert {
  if (windSpeed === null) {
    return { level: 'light', shortLabel: '風速データなし', detail: '風速データ欠損' };
  }
  if (windSpeed <= 1.5) {
    return {
      level: 'calm',
      shortLabel: '無風（長秒◎）',
      detail: '無風（長秒露光◎・湖面リフレクション好機）',
    };
  }
  if (windSpeed <= 3.5) {
    return {
      level: 'light',
      shortLabel: '微風（通常可）',
      detail: '微風（通常露光可）',
    };
  }
  if (windSpeed <= 5.0) {
    return {
      level: 'moderate',
      shortLabel: '風あり（ウェイト）',
      detail: '風あり（三脚ストーンバッグ・ウェイト推奨）',
    };
  }
  return {
    level: 'strong',
    shortLabel: '強風ブレ警戒',
    detail: '強風ブレ警戒（ローポジション必須・長焦点注意）',
  };
}

export function evaluateColdAlert(temp: number | null): ColdAlert {
  if (temp === null) {
    return { level: 'normal', shortLabel: '気温不明', detail: '気温データ欠損' };
  }
  if (temp <= 0.0) {
    return {
      level: 'freezing',
      shortLabel: '氷点下・密封撤収',
      detail:
        '氷点下・凍結注意（撤収して暖かい車内へ戻す前にカメラをジップロック等で密封し内部結露を防止）',
    };
  }
  if (temp <= 5.0) {
    return {
      level: 'cold',
      shortLabel: '低温電池消耗注意',
      detail: '低温バッテリー消耗注意（予備電池保温）',
    };
  }
  return {
    level: 'normal',
    shortLabel: '通常気温',
    detail: '通常気温域',
  };
}

function computeHourlyStarScore(params: {
  isAstronomicalNight: boolean;
  isDarkWindow: boolean;
  moonAltitude: number;
  moonIllumination: number;
  cloudTotal: number | null;
  cloudLow: number | null;
  cloudMid: number | null;
  cloudHigh: number | null;
  humidity: number | null;
  windSpeed: number | null;
  precipitation: number | null;
}): number {
  if (!params.isAstronomicalNight) {
    return 0;
  }

  // 1. Cloud cover component (max 55 points): high/mid/low all <= 20% gets top marks
  const cTotal = params.cloudTotal ?? 50;
  const cLow = params.cloudLow ?? cTotal;
  const cMid = params.cloudMid ?? cTotal;
  const cHigh = params.cloudHigh ?? cTotal;

  let cloudPts = 0;
  if (cLow <= 20 && cMid <= 20 && cHigh <= 20 && cTotal <= 20) {
    // Exceptional all-layer clarity
    cloudPts = 55 - (cTotal * 0.35 + (cLow + cMid + cHigh) * 0.1);
  } else {
    const weightedCloud = cTotal * 0.55 + Math.max(cLow, cMid, cHigh) * 0.45;
    cloudPts = Math.max(0, 50 * (1 - weightedCloud / 100));
  }

  // Precipitation immediately kills astrophotography
  if ((params.precipitation ?? 0) >= 0.1) {
    cloudPts = Math.min(cloudPts, 5);
  }

  // 2. Dark window / Moon factor (max 25 points)
  let darkPts = 0;
  if (params.isDarkWindow) {
    darkPts = 25;
  } else if (params.moonAltitude > 0) {
    // Partial penalty scaled by moon illumination & elevation
    const illumFactor = Math.min(1, params.moonIllumination / 100);
    const altFactor = Math.min(1, Math.max(0.15, params.moonAltitude / 45));
    darkPts = Math.max(0, 22 * (1 - illumFactor * altFactor));
  }

  // 3. Relative humidity / atmospheric transparency & light-pollution scatter (max 12 points)
  const rh = params.humidity ?? 75;
  let humidityPts = 12;
  if (rh <= 55) humidityPts = 12;
  else if (rh <= 70) humidityPts = 10;
  else if (rh <= 82) humidityPts = 7;
  else if (rh <= 90) humidityPts = 4;
  else humidityPts = 1;

  // 4. Wind stability for long-exposure sharpness (max 8 points)
  const wind = params.windSpeed ?? 2.0;
  let windPts = 8;
  if (wind <= 1.5) windPts = 8;
  else if (wind <= 3.5) windPts = 6;
  else if (wind <= 5.0) windPts = 3;
  else windPts = 0;

  let total = cloudPts + darkPts + humidityPts + windPts;
  if ((params.precipitation ?? 0) >= 0.2) {
    total = Math.min(total, 8);
  }
  return clampScore(total);
}

function computeSeaOfCloudsScore(params: {
  elevation: number | null;
  temp: number | null;
  dewPoint: number | null;
  humidity: number | null;
  cloudLow: number | null;
  cloudMid: number | null;
  cloudHigh: number | null;
  windSpeed: number | null;
  precipitation: number | null;
  temp925: number | null;
  temp850: number | null;
  basinTemp: number | null;
  basinHumidity: number | null;
  basinDewPoint: number | null;
  prevDayTempRange: number | null;
  prevDayPrecipSum: number;
}): { score: number; factors: string[] } {
  const factors: string[] = [];
  let score = 0;

  // ① Mid & High cloud <= 20% (radiative cooling clear sky): max 30 pts
  const cMid = params.cloudMid ?? 50;
  const cHigh = params.cloudHigh ?? 50;
  if (cMid <= 20 && cHigh <= 20) {
    score += 30;
    factors.push('中上層快晴(放射冷却◎)');
  } else if (cMid <= 40 && cHigh <= 40) {
    score += 18;
    factors.push('中上層やや薄雲');
  } else if (cMid <= 65 && cHigh <= 65) {
    score += 6;
  } else {
    score -= 10;
    factors.push('中上層雲厚く放射冷却弱');
  }

  // ② Low clouds OR basin moisture saturation (RH >= 90% or ΔTd <= 2°C): max 32 pts
  const cLow = params.cloudLow ?? 0;
  const basinDeltaTd =
    params.basinTemp !== null && params.basinDewPoint !== null
      ? params.basinTemp - params.basinDewPoint
      : null;
  const spotDeltaTd =
    params.temp !== null && params.dewPoint !== null ? params.temp - params.dewPoint : null;

  let moisturePts = 0;
  if (params.basinHumidity !== null || basinDeltaTd !== null) {
    const bRh = params.basinHumidity ?? 0;
    if (bRh >= 92 || (basinDeltaTd !== null && basinDeltaTd <= 1.5)) {
      moisturePts = 32;
      factors.push(`眼下盆地飽和(湿度${Math.round(bRh)}%/ΔTd${basinDeltaTd?.toFixed(1) ?? '-'}℃)`);
    } else if (bRh >= 90 || (basinDeltaTd !== null && basinDeltaTd <= 2.0)) {
      moisturePts = 26;
      factors.push(`眼下高湿(湿度${Math.round(bRh)}%)`);
    } else if (bRh >= 82 || cLow >= 45) {
      moisturePts = 18;
      factors.push(cLow >= 45 ? `下層雲${Math.round(cLow)}%` : '眼下湿潤傾向');
    } else if (cLow >= 25) {
      moisturePts = 10;
    }
  } else {
    // No separate basin coordinate: use low cloud cover + spot near-saturation
    const sRh = params.humidity ?? 0;
    if (cLow >= 55) {
      moisturePts = 30;
      factors.push(`下層雲発達(${Math.round(cLow)}%)`);
    } else if (cLow >= 30 || sRh >= 90 || (spotDeltaTd !== null && spotDeltaTd <= 2.0)) {
      moisturePts = 24;
      factors.push(sRh >= 90 ? `高湿飽和(${Math.round(sRh)}%)` : `下層雲${Math.round(cLow)}%`);
    } else if (cLow >= 15 || sRh >= 82) {
      moisturePts = 12;
    }
  }
  score += moisturePts;

  // ③ Early morning wind <= 2.5 m/s (heavy penalty >= 4.0 m/s): max 20 pts
  const wind = params.windSpeed ?? 2.5;
  if (wind <= 1.5) {
    score += 20;
    factors.push('無風(霧停滞◎)');
  } else if (wind <= 2.5) {
    score += 15;
    factors.push('微風(雲海維持可)');
  } else if (wind < 4.0) {
    score += 4;
  } else {
    score -= 28;
    factors.push(`強風${wind.toFixed(1)}m/s(霧飛散リスク大)`);
  }

  // ④ Bonuses: diurnal temperature drop + inversion tendency + previous day light rain
  if (params.prevDayTempRange !== null && params.prevDayTempRange >= 10) {
    score += 8;
    factors.push(`前日寒暖差${params.prevDayTempRange.toFixed(1)}℃`);
  } else if (params.prevDayTempRange !== null && params.prevDayTempRange >= 7) {
    score += 4;
  }

  // Inversion layer check: compare surface/basin temp with 925hPa (~750m) and 850hPa (~1500m)
  const baseTemp = params.basinTemp ?? params.temp;
  const elev = params.elevation ?? 400;
  const upperTemp = elev >= 700 ? params.temp850 : (params.temp925 ?? params.temp850);
  if (baseTemp !== null && upperTemp !== null) {
    // Normally air cools ~0.65°C per 100m; if upperTemp >= baseTemp - 1.5°C, strong thermal inversion exists
    if (upperTemp >= baseTemp) {
      score += 10;
      factors.push('逆転層あり(蓋効果◎)');
    } else if (upperTemp >= baseTemp - 2.0) {
      score += 5;
      factors.push('弱逆転傾向');
    }
  }

  // Previous day light precipitation (0.5mm - 18mm supplies valley moisture without storming)
  if (params.prevDayPrecipSum >= 0.5 && params.prevDayPrecipSum <= 20) {
    score += 8;
    factors.push(`前日降水${params.prevDayPrecipSum.toFixed(1)}mm(水蒸気供給)`);
  } else if (params.prevDayPrecipSum > 20) {
    score += 4;
    factors.push('前日雨上がり');
  }

  // Active rain during 04:00-08:00 reduces radiative basin sea-of-clouds quality
  if ((params.precipitation ?? 0) >= 0.5) {
    score -= 25;
    factors.push('早朝降雨あり');
  }

  return { score: clampScore(score), factors };
}

function maxDewSeverity(a: DewLevel, b: DewLevel): DewLevel {
  const rank: Record<DewLevel, number> = { low: 0, caution: 1, danger: 2 };
  return rank[a] >= rank[b] ? a : b;
}

function maxColdSeverity(a: ColdLevel, b: ColdLevel): ColdLevel {
  const rank: Record<ColdLevel, number> = { normal: 0, cold: 1, freezing: 2 };
  return rank[a] >= rank[b] ? a : b;
}

function maxWindSeverity(a: WindLevel, b: WindLevel): WindLevel {
  const rank: Record<WindLevel, number> = { calm: 0, light: 1, moderate: 2, strong: 3 };
  return rank[a] >= rank[b] ? a : b;
}

export function buildSevenNightForecasts(
  spot: Spot,
  bundle: SpotWeatherBundle
): NightForecastSummary[] {
  const elevation = bundle.elevation ?? 0;
  const observer = new Astronomy.Observer(spot.lat, spot.lon, elevation);
  const mainH = bundle.main.hourly;
  const basinH = bundle.basin?.hourly ?? null;

  // Build quick lookup from time string -> index
  const mainIndex = new Map<string, number>();
  mainH.time.forEach((t, idx) => mainIndex.set(t, idx));

  const basinIndex = new Map<string, number>();
  if (basinH) {
    basinH.time.forEach((t, idx) => basinIndex.set(t, idx));
  }

  // Extract unique dates present in the 8-day forecast
  const uniqueDates = Array.from(new Set(mainH.time.map((t) => t.slice(0, 10))));
  // We construct up to 7 nights: Day 0..6 (each night uses Day i 18:00..23:00 + Day i+1 00:00..09:00)
  const nightCount = Math.min(7, Math.max(0, uniqueDates.length - 1));
  const nights: NightForecastSummary[] = [];

  for (let dIdx = 0; dIdx < nightCount; dIdx++) {
    const eveningDate = uniqueDates[dIdx];
    const morningDate = uniqueDates[dIdx + 1];

    // Precompute previous daytime (06:00..18:00 on eveningDate) temp range & precipitation sum for Sea of Clouds bonus
    let dayMaxTemp: number | null = null;
    let dayMinTemp: number | null = null;
    let prevDayPrecipSum = 0;

    for (let hr = 0; hr < 24; hr++) {
      const key = `${eveningDate}T${String(hr).padStart(2, '0')}:00`;
      const i = mainIndex.get(key);
      if (i === undefined) continue;
      const t = mainH.temperature_2m[i];
      const p = mainH.precipitation[i];
      if (t !== null) {
        dayMaxTemp = dayMaxTemp === null ? t : Math.max(dayMaxTemp, t);
        dayMinTemp = dayMinTemp === null ? t : Math.min(dayMinTemp, t);
      }
      if (p !== null && p > 0) {
        prevDayPrecipSum += p;
      }
    }

    const prevDayTempRange =
      dayMaxTemp !== null && dayMinTemp !== null ? dayMaxTemp - dayMinTemp : null;

    // Build 16 hourly slots: eveningDate 18..23 + morningDate 00..09
    const slotKeys: Array<{ isoTime: string; dateKey: string; hour: number }> = [];
    for (let hr = 18; hr <= 23; hr++) {
      slotKeys.push({
        isoTime: `${eveningDate}T${String(hr).padStart(2, '0')}:00`,
        dateKey: eveningDate,
        hour: hr,
      });
    }
    for (let hr = 0; hr <= 9; hr++) {
      slotKeys.push({
        isoTime: `${morningDate}T${String(hr).padStart(2, '0')}:00`,
        dateKey: morningDate,
        hour: hr,
      });
    }

    const hours: HourlyAstroWeather[] = [];
    let bestStarScore = 0;
    let bestStarHour: string | null = null;
    let bestSeaOfCloudsScore = 0;
    let bestSeaOfCloudsHour: string | null = null;
    let hasMilkyWayPrimeWindow = false;

    const darkSlotLabels: string[] = [];
    const mwCoreSlotLabels: string[] = [];
    let mwIdealCount = 0;
    let peakAlt = -90;
    let peakAz = 0;
    let peakTime: string | null = null;

    let maxDew: DewLevel = 'low';
    let heaterHours = 0;
    let minTemp: number | null = null;
    let maxWind: number | null = null;
    let worstCold: ColdLevel = 'normal';
    let worstWind: WindLevel = 'calm';

    for (const slot of slotKeys) {
      const mIdx = mainIndex.get(slot.isoTime);
      const bIdx = basinIndex.get(slot.isoTime);

      const temp = mIdx !== undefined ? mainH.temperature_2m[mIdx] : null;
      const humidity = mIdx !== undefined ? mainH.relative_humidity_2m[mIdx] : null;
      const dewPoint = mIdx !== undefined ? mainH.dew_point_2m[mIdx] : null;
      const precipitation = mIdx !== undefined ? mainH.precipitation[mIdx] : null;
      const cloudTotal = mIdx !== undefined ? mainH.cloud_cover[mIdx] : null;
      const cloudLow = mIdx !== undefined ? mainH.cloud_cover_low[mIdx] : null;
      const cloudMid = mIdx !== undefined ? mainH.cloud_cover_mid[mIdx] : null;
      const cloudHigh = mIdx !== undefined ? mainH.cloud_cover_high[mIdx] : null;
      const windSpeed = mIdx !== undefined ? mainH.wind_speed_10m[mIdx] : null;
      const windDirection = mIdx !== undefined ? mainH.wind_direction_10m[mIdx] : null;
      const temp925 = mIdx !== undefined ? mainH.temperature_925hPa[mIdx] : null;
      const temp850 = mIdx !== undefined ? mainH.temperature_850hPa[mIdx] : null;

      const basinTemp = bIdx !== undefined && basinH ? basinH.temperature_2m[bIdx] : null;
      const basinHumidity = bIdx !== undefined && basinH ? basinH.relative_humidity_2m[bIdx] : null;
      const basinDewPoint = bIdx !== undefined && basinH ? basinH.dew_point_2m[bIdx] : null;
      const basinDeltaTd =
        basinTemp !== null && basinDewPoint !== null
          ? Math.round((basinTemp - basinDewPoint) * 10) / 10
          : null;

      const dateObj = parseJstIsoToDate(slot.isoTime);
      const astro = computeInstantAstro(dateObj, observer);

      const starScore = computeHourlyStarScore({
        isAstronomicalNight: astro.isAstronomicalNight,
        isDarkWindow: astro.isDarkWindow,
        moonAltitude: astro.moonAltitude,
        moonIllumination: astro.moonIllumination,
        cloudTotal,
        cloudLow,
        cloudMid,
        cloudHigh,
        humidity,
        windSpeed,
        precipitation,
      });

      const isMilkyWayPrimeBadge =
        astro.isDarkWindow &&
        astro.galacticAltitude >= 10 &&
        cloudTotal !== null &&
        cloudTotal <= 20;

      if (isMilkyWayPrimeBadge) {
        hasMilkyWayPrimeWindow = true;
      }

      // Sea of clouds score evaluated during early morning 04:00..08:00
      let seaOfCloudsScore: number | null = null;
      let seaOfCloudsFactors: string[] = [];
      if (slot.hour >= 4 && slot.hour <= 8) {
        const soc = computeSeaOfCloudsScore({
          elevation: bundle.elevation,
          temp,
          dewPoint,
          humidity,
          cloudLow,
          cloudMid,
          cloudHigh,
          windSpeed,
          precipitation,
          temp925,
          temp850,
          basinTemp,
          basinHumidity,
          basinDewPoint,
          prevDayTempRange,
          prevDayPrecipSum,
        });
        seaOfCloudsScore = soc.score;
        seaOfCloudsFactors = soc.factors;
        if (soc.score >= bestSeaOfCloudsScore) {
          bestSeaOfCloudsScore = soc.score;
          bestSeaOfCloudsHour = `${String(slot.hour).padStart(2, '0')}:00`;
        }
      }

      const dewAlert = evaluateDewAlert(temp, dewPoint, humidity, cloudTotal);
      const windAlert = evaluateWindAlert(windSpeed);
      const coldAlert = evaluateColdAlert(temp);

      const displayHour = `${String(slot.hour).padStart(2, '0')}:00`;

      if (astro.isAstronomicalNight && starScore >= bestStarScore) {
        bestStarScore = starScore;
        bestStarHour = displayHour;
      }

      if (astro.isDarkWindow) {
        darkSlotLabels.push(displayHour);
        if (astro.galacticAltitude > peakAlt) {
          peakAlt = astro.galacticAltitude;
          peakAz = astro.galacticAzimuth;
          peakTime = displayHour;
        }
      }

      if (astro.isMilkyWayCoreTime) {
        mwCoreSlotLabels.push(displayHour);
      }
      if (astro.isMilkyWayCoreIdeal) {
        mwIdealCount++;
      }

      // Aggregate nighttime gear risks (19:00..06:00 shooting span)
      if (slot.hour >= 19 || slot.hour <= 6) {
        maxDew = maxDewSeverity(maxDew, dewAlert.level);
        if (dewAlert.level === 'danger' || dewAlert.level === 'caution') {
          heaterHours++;
        }
        if (temp !== null) {
          minTemp = minTemp === null ? temp : Math.min(minTemp, temp);
        }
        if (windSpeed !== null) {
          maxWind = maxWind === null ? windSpeed : Math.max(maxWind, windSpeed);
        }
        worstCold = maxColdSeverity(worstCold, coldAlert.level);
        worstWind = maxWindSeverity(worstWind, windAlert.level);
      }

      hours.push({
        isoTime: slot.isoTime,
        dateKey: slot.dateKey,
        hour: slot.hour,
        displayHour,
        temp,
        humidity,
        dewPoint,
        precipitation,
        cloudTotal,
        cloudLow,
        cloudMid,
        cloudHigh,
        windSpeed,
        windDirection,
        windDirLabel: windDirection !== null ? azimuthToCompass(windDirection) : '--',
        temp925,
        temp850,
        basinTemp,
        basinHumidity,
        basinDewPoint,
        basinDeltaTd,
        ...astro,
        starScore,
        isMilkyWayPrimeBadge,
        seaOfCloudsScore,
        seaOfCloudsFactors,
        dewAlert,
        windAlert,
        coldAlert,
      });
    }

    const midnightRef = hours.find((h) => h.hour === 0) ?? hours[Math.floor(hours.length / 2)];
    const { moonriseLabel, moonsetLabel } = computeNightMoonRiseSet(eveningDate, observer);

    const isMilkyWayOffSeason = darkSlotLabels.length > 0 && mwCoreSlotLabels.length === 0;
    let milkyWaySeasonSummary: string;
    if (isMilkyWayOffSeason) {
      milkyWaySeasonSummary =
        '中心部オフシーズン（頭上の淡い『冬の天の川』・オリオン座方面の星景期）';
    } else if (mwCoreSlotLabels.length > 0 && peakTime) {
      const peakHourObj = hours.find((h) => h.displayHour === peakTime);
      milkyWaySeasonSummary = peakHourObj
        ? `${peakHourObj.compositionLabel}（ピーク ${peakTime}・高度${peakAlt.toFixed(1)}°）`
        : `銀河中心ピーク ${peakTime}（高度${peakAlt.toFixed(1)}°）`;
    } else {
      milkyWaySeasonSummary = '暗夜時間なし（月明かり優勢）';
    }

    const formatSpan = (labels: string[]): string => {
      if (labels.length === 0) return 'なし';
      const first = labels[0];
      const lastHourNum = (Number(labels[labels.length - 1].slice(0, 2)) + 1) % 24;
      return `${first}〜${String(lastHourNum).padStart(2, '0')}:00`;
    };

    const dayOfWeek = getDayOfWeekJst(eveningDate);
    const heaterRecommendedHours = heaterHours > 0 ? heaterHours : 0;
    const heaterEstimatedWh = Math.round(heaterRecommendedHours * HEATER_WATTS * 10) / 10;

    nights.push({
      nightId: eveningDate,
      eveningDateLabel: formatShortJapaneseDate(eveningDate),
      morningDateLabel: formatShortJapaneseDate(morningDate),
      dayOfWeek,
      isWeekendNight: dayOfWeek === 5 || dayOfWeek === 6,
      elevation: bundle.elevation,
      hours,
      bestStarScore,
      bestStarHour,
      bestSeaOfCloudsScore,
      bestSeaOfCloudsHour,
      hasMilkyWayPrimeWindow,
      moonAge: midnightRef ? midnightRef.moonAge : 0,
      moonIllumination: midnightRef ? midnightRef.moonIllumination : 0,
      moonriseLabel,
      moonsetLabel,
      darkWindowHours: darkSlotLabels.length,
      darkWindowRange: formatSpan(darkSlotLabels),
      milkyWayCoreHours: mwCoreSlotLabels.length,
      milkyWayIdealHours: mwIdealCount,
      milkyWayRange: formatSpan(mwCoreSlotLabels),
      milkyWayPeakTime: mwCoreSlotLabels.length > 0 ? peakTime : null,
      milkyWayPeakAlt: mwCoreSlotLabels.length > 0 && peakAlt > -90 ? peakAlt : null,
      milkyWayPeakAz: mwCoreSlotLabels.length > 0 && peakAlt > -90 ? peakAz : null,
      milkyWayPeakCompass:
        mwCoreSlotLabels.length > 0 && peakAlt > -90 ? azimuthToCompass(peakAz) : null,
      milkyWaySeasonSummary,
      isMilkyWayOffSeason,
      maxDewLevel: maxDew,
      heaterRecommendedHours,
      heaterEstimatedWh,
      minTemp,
      maxWindSpeed: maxWind,
      worstColdLevel: worstCold,
      worstWindLevel: worstWind,
    });
  }

  return nights;
}
