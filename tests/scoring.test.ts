import { describe, expect, it } from 'vitest';
import {
  buildSevenNightForecasts,
  evaluateColdAlert,
  evaluateDewAlert,
  evaluateWindAlert,
} from '../src/lib/scoring';
import type { OpenMeteoHourly, Spot, SpotWeatherBundle } from '../src/types/astro';

function makeHourlySeries(
  dates: string[],
  overrides: Partial<Record<Exclude<keyof OpenMeteoHourly, 'time'>, number | null>> = {},
  daytimeTempHigh = 18
): OpenMeteoHourly {
  const time: string[] = [];
  const temperature_2m: Array<number | null> = [];
  const relative_humidity_2m: Array<number | null> = [];
  const dew_point_2m: Array<number | null> = [];
  const precipitation: Array<number | null> = [];
  const cloud_cover: Array<number | null> = [];
  const cloud_cover_low: Array<number | null> = [];
  const cloud_cover_mid: Array<number | null> = [];
  const cloud_cover_high: Array<number | null> = [];
  const wind_speed_10m: Array<number | null> = [];
  const wind_direction_10m: Array<number | null> = [];
  const temperature_925hPa: Array<number | null> = [];
  const temperature_850hPa: Array<number | null> = [];

  for (const date of dates) {
    for (let hr = 0; hr < 24; hr++) {
      time.push(`${date}T${String(hr).padStart(2, '0')}:00`);
      const isDay = hr >= 11 && hr <= 15;
      const baseTemp =
        overrides.temperature_2m !== undefined ? overrides.temperature_2m : isDay ? daytimeTempHigh : 4;
      temperature_2m.push(baseTemp);
      relative_humidity_2m.push(overrides.relative_humidity_2m ?? 50);
      dew_point_2m.push(overrides.dew_point_2m ?? -3);
      precipitation.push(overrides.precipitation ?? 0);
      cloud_cover.push(overrides.cloud_cover ?? 5);
      cloud_cover_low.push(overrides.cloud_cover_low ?? 5);
      cloud_cover_mid.push(overrides.cloud_cover_mid ?? 5);
      cloud_cover_high.push(overrides.cloud_cover_high ?? 5);
      wind_speed_10m.push(overrides.wind_speed_10m ?? 1.0);
      wind_direction_10m.push(overrides.wind_direction_10m ?? 180);
      temperature_925hPa.push(overrides.temperature_925hPa ?? 6);
      temperature_850hPa.push(overrides.temperature_850hPa ?? 5);
    }
  }

  return {
    time,
    temperature_2m,
    relative_humidity_2m,
    dew_point_2m,
    precipitation,
    cloud_cover,
    cloud_cover_low,
    cloud_cover_mid,
    cloud_cover_high,
    wind_speed_10m,
    wind_direction_10m,
    temperature_925hPa,
    temperature_850hPa,
  };
}

const SAMPLE_SPOT: Spot = {
  id: 'bihoro-pass',
  name: '美幌峠（阿寒摩周国立公園）',
  region: '北海道網走郡美幌町',
  category: 'benchmark',
  accessTime: '標高約525m・カルデラ雲海',
  lat: 43.6486,
  lon: 144.2481,
  basinLat: 43.6333,
  basinLon: 144.3333,
  basinLabel: '眼下（屈斜路湖面）',
  memo: 'テスト用スポット',
  sourceUrl: 'https://www.town.bihoro.hokkaido.jp/',
};

describe('scoring alerts', () => {
  it('evaluates dew alerts across danger, caution, and low thresholds', () => {
    expect(evaluateDewAlert(5.0, 3.5, 85, 10).level).toBe('danger'); // deltaTd 1.5 <= 2.0
    expect(evaluateDewAlert(10.0, 4.0, 92, 10).level).toBe('danger'); // RH >= 90
    expect(evaluateDewAlert(8.0, 4.5, 75, 20).level).toBe('caution'); // deltaTd 3.5, clear sky
    expect(evaluateDewAlert(8.0, 4.5, 75, 80).level).toBe('low'); // overcast suppresses radiative cooling
    expect(evaluateDewAlert(12.0, 4.0, 60, 10).level).toBe('low'); // deltaTd 8.0
  });

  it('evaluates wind alerts across calm, light, moderate, strong, and missing', () => {
    expect(evaluateWindAlert(null).level).toBe('light');
    expect(evaluateWindAlert(1.2).level).toBe('calm');
    expect(evaluateWindAlert(3.0).level).toBe('light');
    expect(evaluateWindAlert(4.5).level).toBe('moderate');
    expect(evaluateWindAlert(6.5).level).toBe('strong');
  });

  it('evaluates cold alerts across freezing, cold, normal, and missing', () => {
    expect(evaluateColdAlert(null).level).toBe('normal');
    expect(evaluateColdAlert(-1.0).level).toBe('freezing');
    expect(evaluateColdAlert(3.5).level).toBe('cold');
    expect(evaluateColdAlert(12.0).level).toBe('normal');
  });
});

describe('buildSevenNightForecasts', () => {
  it('scores a clear new-moon night much higher than an overcast rainy night', () => {
    // 2026-06-15 is around new moon
    const dates = ['2026-06-15', '2026-06-16', '2026-06-17'];

    const clearBundle: SpotWeatherBundle = {
      spotId: SAMPLE_SPOT.id,
      fetchedAt: '2026-06-15T00:00:00.000Z',
      elevation: 525,
      basinElevation: 121,
      main: {
        latitude: SAMPLE_SPOT.lat,
        longitude: SAMPLE_SPOT.lon,
        elevation: 525,
        timezone: 'Asia/Tokyo',
        hourly: makeHourlySeries(dates, {
          cloud_cover: 0,
          cloud_cover_low: 0,
          cloud_cover_mid: 0,
          cloud_cover_high: 0,
          relative_humidity_2m: 50,
          wind_speed_10m: 1.0,
          precipitation: 0,
        }),
      },
      basin: null,
    };

    const rainyBundle: SpotWeatherBundle = {
      ...clearBundle,
      main: {
        ...clearBundle.main,
        hourly: makeHourlySeries(dates, {
          cloud_cover: 100,
          cloud_cover_low: 95,
          cloud_cover_mid: 90,
          cloud_cover_high: 85,
          relative_humidity_2m: 96,
          wind_speed_10m: 7.0,
          precipitation: 2.5,
        }),
      },
    };

    const clearNights = buildSevenNightForecasts(SAMPLE_SPOT, clearBundle);
    const rainyNights = buildSevenNightForecasts(SAMPLE_SPOT, rainyBundle);

    expect(clearNights).toHaveLength(2);
    expect(clearNights[0].hours).toHaveLength(16); // 18:00..09:00
    expect(clearNights[0].bestStarScore).toBeGreaterThanOrEqual(90);
    expect(rainyNights[0].bestStarScore).toBeLessThanOrEqual(10);
    expect(clearNights[0].bestStarScore).toBeGreaterThan(rainyNights[0].bestStarScore + 75);
  });

  it('scores ideal basin sea-of-clouds conditions high and penalizes strong early-morning winds', () => {
    const dates = ['2026-10-15', '2026-10-16'];

    const idealSeaOfCloudsBundle: SpotWeatherBundle = {
      spotId: SAMPLE_SPOT.id,
      fetchedAt: '2026-10-15T00:00:00.000Z',
      elevation: 525,
      basinElevation: 121,
      main: {
        latitude: SAMPLE_SPOT.lat,
        longitude: SAMPLE_SPOT.lon,
        elevation: 525,
        timezone: 'Asia/Tokyo',
        hourly: makeHourlySeries(
          dates,
          {
            cloud_cover: 10,
            cloud_cover_low: 20,
            cloud_cover_mid: 5,
            cloud_cover_high: 5,
            wind_speed_10m: 1.0,
            precipitation: 0,
            temperature_925hPa: 8,
            temperature_850hPa: 7,
          },
          18
        ),
      },
      basin: {
        latitude: SAMPLE_SPOT.basinLat!,
        longitude: SAMPLE_SPOT.basinLon!,
        elevation: 121,
        timezone: 'Asia/Tokyo',
        hourly: makeHourlySeries(dates, {
          temperature_2m: 4.0,
          dew_point_2m: 3.2,
          relative_humidity_2m: 95,
        }),
      },
    };

    const windyBundle: SpotWeatherBundle = {
      ...idealSeaOfCloudsBundle,
      main: {
        ...idealSeaOfCloudsBundle.main,
        hourly: makeHourlySeries(dates, {
          cloud_cover: 80,
          cloud_cover_low: 10,
          cloud_cover_mid: 80,
          cloud_cover_high: 80,
          wind_speed_10m: 6.5,
          precipitation: 1.0,
          temperature_925hPa: -2,
          temperature_850hPa: -6,
        }),
      },
    };

    const ideal = buildSevenNightForecasts(SAMPLE_SPOT, idealSeaOfCloudsBundle)[0];
    const windy = buildSevenNightForecasts(SAMPLE_SPOT, windyBundle)[0];

    expect(ideal.bestSeaOfCloudsScore).toBeGreaterThanOrEqual(85);
    expect(ideal.bestSeaOfCloudsHour).toMatch(/^0[4-8]:00$/);
    expect(windy.bestSeaOfCloudsScore).toBeLessThan(ideal.bestSeaOfCloudsScore - 40);
  });

  it('accumulates lens heater hours and Wh when nighttime dew risk is caution/danger', () => {
    const dates = ['2026-10-15', '2026-10-16'];
    const humidBundle: SpotWeatherBundle = {
      spotId: SAMPLE_SPOT.id,
      fetchedAt: '2026-10-15T00:00:00.000Z',
      elevation: 525,
      basinElevation: null,
      main: {
        latitude: SAMPLE_SPOT.lat,
        longitude: SAMPLE_SPOT.lon,
        elevation: 525,
        timezone: 'Asia/Tokyo',
        hourly: makeHourlySeries(dates, {
          temperature_2m: 5.0,
          dew_point_2m: 4.0,
          relative_humidity_2m: 93,
          cloud_cover: 10,
        }),
      },
      basin: null,
    };

    const night = buildSevenNightForecasts(SAMPLE_SPOT, humidBundle)[0];
    expect(night.maxDewLevel).toBe('danger');
    expect(night.heaterRecommendedHours).toBe(12); // 19:00..06:00 inclusive = 12 slots
    expect(night.heaterEstimatedWh).toBe(90); // 12 * 7.5W
  });
});
