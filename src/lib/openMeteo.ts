import type { GeocodingResult, OpenMeteoResponse, Spot, SpotWeatherBundle } from '../types/astro';

const OPEN_METEO_FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const OPEN_METEO_GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';

const HOURLY_VARIABLES = [
  'temperature_2m',
  'relative_humidity_2m',
  'dew_point_2m',
  'precipitation',
  'cloud_cover',
  'cloud_cover_low',
  'cloud_cover_mid',
  'cloud_cover_high',
  'wind_speed_10m',
  'wind_direction_10m',
  'temperature_925hPa',
  'temperature_850hPa',
].join(',');

function safeNumberArray(arr: unknown, expectedLength: number): Array<number | null> {
  if (!Array.isArray(arr)) {
    return Array.from({ length: expectedLength }, () => null);
  }
  return Array.from({ length: expectedLength }, (_, idx) => {
    const val = arr[idx];
    return typeof val === 'number' && Number.isFinite(val) ? val : null;
  });
}

async function fetchSingleCoordinateForecast(lat: number, lon: number): Promise<OpenMeteoResponse> {
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    hourly: HOURLY_VARIABLES,
    wind_speed_unit: 'ms',
    timezone: 'Asia/Tokyo',
    forecast_days: '8',
  });

  const url = `${OPEN_METEO_FORECAST_URL}?${params.toString()}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Open-Meteo API エラー (HTTP ${response.status})`);
  }

  const raw = await response.json();
  if (!raw || !raw.hourly || !Array.isArray(raw.hourly.time)) {
    throw new Error('Open-Meteo API から有効な時系列気象データを取得できませんでした。');
  }

  const time: string[] = raw.hourly.time;
  const len = time.length;

  return {
    latitude: typeof raw.latitude === 'number' ? raw.latitude : lat,
    longitude: typeof raw.longitude === 'number' ? raw.longitude : lon,
    elevation: typeof raw.elevation === 'number' && Number.isFinite(raw.elevation) ? raw.elevation : null,
    timezone: typeof raw.timezone === 'string' ? raw.timezone : 'Asia/Tokyo',
    hourly: {
      time,
      temperature_2m: safeNumberArray(raw.hourly.temperature_2m, len),
      relative_humidity_2m: safeNumberArray(raw.hourly.relative_humidity_2m, len),
      dew_point_2m: safeNumberArray(raw.hourly.dew_point_2m, len),
      precipitation: safeNumberArray(raw.hourly.precipitation, len),
      cloud_cover: safeNumberArray(raw.hourly.cloud_cover, len),
      cloud_cover_low: safeNumberArray(raw.hourly.cloud_cover_low, len),
      cloud_cover_mid: safeNumberArray(raw.hourly.cloud_cover_mid, len),
      cloud_cover_high: safeNumberArray(raw.hourly.cloud_cover_high, len),
      wind_speed_10m: safeNumberArray(raw.hourly.wind_speed_10m, len),
      wind_direction_10m: safeNumberArray(raw.hourly.wind_direction_10m, len),
      temperature_925hPa: safeNumberArray(raw.hourly.temperature_925hPa, len),
      temperature_850hPa: safeNumberArray(raw.hourly.temperature_850hPa, len),
    },
  };
}

export async function fetchSpotWeatherBundle(spot: Spot): Promise<SpotWeatherBundle> {
  const hasBasin =
    typeof spot.basinLat === 'number' &&
    Number.isFinite(spot.basinLat) &&
    typeof spot.basinLon === 'number' &&
    Number.isFinite(spot.basinLon);

  const mainPromise = fetchSingleCoordinateForecast(spot.lat, spot.lon);
  const basinPromise = hasBasin
    ? fetchSingleCoordinateForecast(spot.basinLat!, spot.basinLon!).catch(() => null)
    : Promise.resolve(null);

  const [main, basin] = await Promise.all([mainPromise, basinPromise]);

  return {
    spotId: spot.id,
    fetchedAt: new Date().toISOString(),
    elevation: main.elevation,
    basinElevation: basin ? basin.elevation : null,
    main,
    basin,
  };
}

export async function searchOpenMeteoLocations(query: string): Promise<GeocodingResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const params = new URLSearchParams({
    name: trimmed,
    count: '5',
    language: 'ja',
    format: 'json',
  });
  const response = await fetch(`${OPEN_METEO_GEOCODING_URL}?${params.toString()}`);
  if (!response.ok) {
    throw new Error(`地名検索エラー (HTTP ${response.status})`);
  }
  const data = await response.json();
  if (!data || !Array.isArray(data.results)) {
    return [];
  }
  return data.results.map((item: Record<string, unknown>) => ({
    id: Number(item.id) || Math.random(),
    name: String(item.name || ''),
    latitude: Number(item.latitude),
    longitude: Number(item.longitude),
    elevation: typeof item.elevation === 'number' ? item.elevation : undefined,
    admin1: typeof item.admin1 === 'string' ? item.admin1 : undefined,
    admin2: typeof item.admin2 === 'string' ? item.admin2 : undefined,
    country: typeof item.country === 'string' ? item.country : undefined,
  }));
}
