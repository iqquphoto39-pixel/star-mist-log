import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchSpotWeatherBundle, searchOpenMeteoLocations } from '../src/lib/openMeteo';
import type { Spot } from '../src/types/astro';

const BASE_SPOT: Spot = {
  id: 'bisei-observatory',
  name: '美星天文台（岡山・美星町）',
  region: '岡山県井原市美星町',
  category: 'local',
  accessTime: '星空保護区',
  lat: 34.672,
  lon: 133.5454,
  basinLat: null,
  basinLon: null,
  basinLabel: '',
  memo: '',
  sourceUrl: 'https://www.bao.city.ibara.okayama.jp/',
};

function makeOpenMeteoJson(lat: number, lon: number, elevation: number, partialMissing = false) {
  return {
    latitude: lat,
    longitude: lon,
    elevation,
    timezone: 'Asia/Tokyo',
    hourly: {
      time: ['2026-12-15T18:00', '2026-12-15T19:00'],
      temperature_2m: partialMissing ? [5.0, 'bad-value'] : [5.0, 4.2],
      relative_humidity_2m: [70, 74],
      dew_point_2m: [0.0, 0.1],
      precipitation: [0, 0],
      cloud_cover: [10, 15],
      cloud_cover_low: [5, 5],
      cloud_cover_mid: [5, 10],
      cloud_cover_high: [0, 0],
      wind_speed_10m: [1.5, 1.2],
      wind_direction_10m: [180, 190],
      temperature_925hPa: [2.0, 1.8],
      temperature_850hPa: [-1.0, -1.2],
    },
  };
}

describe('openMeteo client (with mocked fetch)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('fetches main forecast only when no basin coordinates are configured and sanitizes non-numeric entries', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => makeOpenMeteoJson(34.672, 133.5454, 420, true),
    });
    vi.stubGlobal('fetch', fetchMock);

    const bundle = await fetchSpotWeatherBundle(BASE_SPOT);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const calledUrl = String(fetchMock.mock.calls[0][0]);
    expect(calledUrl).toContain('https://api.open-meteo.com/v1/forecast?');
    expect(calledUrl).toContain('latitude=34.672');
    expect(calledUrl).toContain('longitude=133.5454');
    expect(calledUrl).toContain('wind_speed_unit=ms');

    expect(bundle.spotId).toBe(BASE_SPOT.id);
    expect(bundle.elevation).toBe(420);
    expect(bundle.basin).toBeNull();
    expect(bundle.basinElevation).toBeNull();
    expect(bundle.main.hourly.temperature_2m).toEqual([5.0, null]);
  });

  it('fetches both main and basin coordinates and falls back gracefully if basin request fails', async () => {
    const spotWithBasin: Spot = {
      ...BASE_SPOT,
      id: 'bihoro-pass',
      lat: 43.6486,
      lon: 144.2481,
      basinLat: 43.6333,
      basinLon: 144.3333,
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => makeOpenMeteoJson(43.6486, 144.2481, 525),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
      });
    vi.stubGlobal('fetch', fetchMock);

    const bundle = await fetchSpotWeatherBundle(spotWithBasin);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(bundle.elevation).toBe(525);
    expect(bundle.basin).toBeNull();
    expect(bundle.basinElevation).toBeNull();
  });

  it('throws on HTTP error from main forecast endpoint', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
      })
    );

    await expect(fetchSpotWeatherBundle(BASE_SPOT)).rejects.toThrow('HTTP 500');
  });

  it('returns empty array for blank geocoding query without calling fetch', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const results = await searchOpenMeteoLocations('   ');
    expect(results).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('parses geocoding search results from Open-Meteo geocoding API', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        results: [
          {
            id: 101,
            name: '美星町',
            latitude: 34.672,
            longitude: 133.5454,
            elevation: 420,
            admin1: '岡山県',
            country: '日本',
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const results = await searchOpenMeteoLocations('美星町');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      id: 101,
      name: '美星町',
      latitude: 34.672,
      longitude: 133.5454,
      elevation: 420,
      admin1: '岡山県',
      country: '日本',
    });
  });
});
