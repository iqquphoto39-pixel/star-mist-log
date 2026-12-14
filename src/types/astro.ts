export type SpotCategory = 'local' | 'benchmark';

export interface Spot {
  id: string;
  name: string;
  region: string;
  category: SpotCategory;
  accessTime: string;
  lat: number;
  lon: number;
  basinLat?: number | null;
  basinLon?: number | null;
  basinLabel?: string;
  memo: string;
  sourceUrl?: string;
}

export interface OpenMeteoHourly {
  time: string[];
  temperature_2m: Array<number | null>;
  relative_humidity_2m: Array<number | null>;
  dew_point_2m: Array<number | null>;
  precipitation: Array<number | null>;
  cloud_cover: Array<number | null>;
  cloud_cover_low: Array<number | null>;
  cloud_cover_mid: Array<number | null>;
  cloud_cover_high: Array<number | null>;
  wind_speed_10m: Array<number | null>;
  wind_direction_10m: Array<number | null>;
  temperature_925hPa: Array<number | null>;
  temperature_850hPa: Array<number | null>;
}

export interface OpenMeteoResponse {
  latitude: number;
  longitude: number;
  elevation: number | null;
  timezone: string;
  hourly: OpenMeteoHourly;
}

export interface SpotWeatherBundle {
  spotId: string;
  fetchedAt: string;
  elevation: number | null;
  basinElevation: number | null;
  main: OpenMeteoResponse;
  basin: OpenMeteoResponse | null;
}

export type DewLevel = 'danger' | 'caution' | 'low';
export type WindLevel = 'calm' | 'light' | 'moderate' | 'strong';
export type ColdLevel = 'freezing' | 'cold' | 'normal';

export interface DewAlert {
  level: DewLevel;
  deltaTd: number | null;
  shortLabel: string;
  detail: string;
}

export interface WindAlert {
  level: WindLevel;
  shortLabel: string;
  detail: string;
}

export interface ColdAlert {
  level: ColdLevel;
  shortLabel: string;
  detail: string;
}

export type MilkyWayCompositionType =
  | 'rising'
  | 'culmination'
  | 'standing'
  | 'visible_other'
  | 'below_horizon';

export interface HourlyAstroWeather {
  isoTime: string; // e.g., "2026-12-12T21:00"
  dateKey: string; // "2026-12-12"
  hour: number; // 0..23
  displayHour: string; // "21:00"
  // Weather (safe null fallbacks)
  temp: number | null;
  humidity: number | null;
  dewPoint: number | null;
  precipitation: number | null;
  cloudTotal: number | null;
  cloudLow: number | null;
  cloudMid: number | null;
  cloudHigh: number | null;
  windSpeed: number | null;
  windDirection: number | null;
  windDirLabel: string;
  temp925: number | null;
  temp850: number | null;
  // Basin weather if configured
  basinTemp: number | null;
  basinHumidity: number | null;
  basinDewPoint: number | null;
  basinDeltaTd: number | null;
  // Astronomy
  sunAltitude: number;
  isAstronomicalNight: boolean; // sunAltitude <= -18
  moonAltitude: number;
  moonAzimuth: number;
  moonIllumination: number; // 0..100
  moonAge: number; // 0..29.53
  isDarkWindow: boolean;
  galacticAltitude: number;
  galacticAzimuth: number;
  galacticCompass: string;
  isMilkyWayCoreTime: boolean; // isDarkWindow && galacticAltitude >= 5
  isMilkyWayCoreIdeal: boolean; // isDarkWindow && galacticAltitude >= 10
  compositionType: MilkyWayCompositionType;
  compositionLabel: string;
  // Deterministic scores & alerts
  starScore: number; // 0..100
  isMilkyWayPrimeBadge: boolean; // coreAlt >= 10 && cloudTotal <= 20 && isDarkWindow
  seaOfCloudsScore: number | null; // 0..100 for 04:00..08:00, else null
  seaOfCloudsFactors: string[];
  dewAlert: DewAlert;
  windAlert: WindAlert;
  coldAlert: ColdAlert;
}

export interface NightForecastSummary {
  nightId: string; // "YYYY-MM-DD" of the evening (18:00 start)
  eveningDateLabel: string; // e.g. "12/12(土)"
  morningDateLabel: string; // e.g. "12/13(日)"
  dayOfWeek: number; // 0 Sun .. 6 Sat (of the evening)
  isWeekendNight: boolean; // Friday or Saturday night
  elevation: number | null;
  hours: HourlyAstroWeather[]; // 18:00..09:00 (16 entries)
  // Scores
  bestStarScore: number;
  bestStarHour: string | null;
  bestSeaOfCloudsScore: number;
  bestSeaOfCloudsHour: string | null;
  hasMilkyWayPrimeWindow: boolean;
  // Astronomy summary
  moonAge: number;
  moonIllumination: number;
  moonriseLabel: string;
  moonsetLabel: string;
  darkWindowHours: number;
  darkWindowRange: string;
  milkyWayCoreHours: number; // alt >= 5 in dark window
  milkyWayIdealHours: number; // alt >= 10 in dark window
  milkyWayRange: string;
  milkyWayPeakTime: string | null;
  milkyWayPeakAlt: number | null;
  milkyWayPeakAz: number | null;
  milkyWayPeakCompass: string | null;
  milkyWaySeasonSummary: string;
  isMilkyWayOffSeason: boolean;
  // Gear & Alerts summary
  maxDewLevel: DewLevel;
  heaterRecommendedHours: number;
  heaterEstimatedWh: number; // 7.5W (5V/1.5A) * hours
  minTemp: number | null;
  maxWindSpeed: number | null;
  worstColdLevel: ColdLevel;
  worstWindLevel: WindLevel;
}

export type CalendarRank = 'S' | 'A' | 'B' | 'C';

export interface MonthlyCalendarDay {
  dateKey: string; // "YYYY-MM-DD"
  day: number;
  dayOfWeek: number; // 0..6
  isFriOrSat: boolean;
  moonAge: number;
  moonIllumination: number;
  moonriseLabel: string;
  moonsetLabel: string;
  darkWindowHours: number;
  darkWindowRange: string;
  milkyWayCore10Hours: number;
  milkyWayCore10Range: string;
  milkyWayCore5Hours: number;
  peakCoreAlt: number;
  peakCoreAz: number;
  peakCoreTime: string | null;
  seasonNote: string;
  isOffSeason: boolean;
  weekendRank: CalendarRank | null; // Highlighted for Fri/Sat
  generalRank: CalendarRank;
}

export interface GeocodingResult {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  elevation?: number;
  admin1?: string;
  admin2?: string;
  country?: string;
}

export interface WeekendComparisonRow {
  spot: Spot;
  elevation: number | null;
  fridayNight: NightForecastSummary | null;
  saturdayNight: NightForecastSummary | null;
  bestNightLabel: string;
  bestStarScore: number;
  bestSeaOfCloudsScore: number;
  combinedScore: number;
  milkyWayIdealHours: number;
  heaterWh: number;
  minTemp: number | null;
  error?: string;
}
