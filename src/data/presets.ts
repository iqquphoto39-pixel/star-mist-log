import type { Spot } from '../types/astro';

export const DEFAULT_GEAR_PROFILE = 'フルサイズ一眼 + 24mm F1.8 / 35mm F1.4';

export const STORAGE_KEYS = {
  SPOTS: 'hoshigiri_spots_v1',
  GEAR_PROFILE: 'hoshigiri_gear_profile_v1',
  RED_VISION: 'hoshigiri_red_vision_v1',
  SELECTED_SPOT: 'hoshigiri_selected_spot_v1',
} as const;

export const PRESET_SPOTS: Spot[] = [
  // ■ カテゴリ：「関東・山間部スポット」
  {
    id: 'okutama-tozura',
    name: '奥多摩湖・留浦浮橋〜大麦代',
    region: '東京都奥多摩町',
    category: 'local',
    accessTime: '関東山間部・24h駐車可エリアあり',
    lat: 35.7925,
    lon: 139.0069,
    basinLat: 35.7905,
    basinLon: 139.015,
    basinLabel: '眼下（奥多摩湖面）',
    memo: '都心近郊の天の川定番スポット。東側の光害を山塊が遮り、南〜南西は御前山・道志方面の暗い山並み。夜間閉鎖の駐車場もあるため24時間利用可能な駐車場を利用。晩秋〜冬は湖霧も発生。',
  },
  {
    id: 'uenohara-akiyama',
    name: '上野原・秋山エリア',
    region: '山梨県上野原市',
    category: 'local',
    accessTime: '中央道・上野原ICエリア',
    lat: 35.5786,
    lon: 139.1064,
    basinLat: null,
    basinLon: null,
    basinLabel: '',
    memo: '南天の暗さに定評のある山間部。都心・八王子方面の光害を北東（背後）に置け、南〜南西は道志・丹沢の深い山塊で長時間露光向き。',
  },
  {
    id: 'uenohara-yaeyama',
    name: '上野原・河岸段丘 八重山／棡原高台',
    region: '山梨県上野原市',
    category: 'local',
    accessTime: '山梨東部・盆地雲海エリア',
    lat: 35.6475,
    lon: 139.1039,
    basinLat: 35.619,
    basinLon: 139.113,
    basinLabel: '眼下（桂川・上野原盆地底）',
    memo: '関東近郊の本格盆地雲海スポット。秋〜初冬の雨上がり翌朝、桂川・鶴川の水蒸気で河岸段丘を覆う濃い雲海が発生。南側は比較的暗いが市街地街灯あり。',
  },
  {
    id: 'hanno-kaoburi',
    name: '飯能・顔振峠',
    region: '埼玉県飯能市',
    category: 'local',
    accessTime: '奥武蔵グリーンライン沿い',
    lat: 35.9022,
    lon: 139.2081,
    basinLat: 35.9105,
    basinLon: 139.225,
    basinLabel: '眼下（吾野・越生側の谷）',
    memo: '車アクセスしやすい雲海＆夜景スポット。東〜南東は都心光害が強いため昇り天の川は白飛び注意。星景は天の川が南西（秩父・奥多摩山塊側）へ回る時間帯が狙い目。',
  },
  {
    id: 'chichibu-minoyama',
    name: '秩父・美の山公園',
    region: '埼玉県秩父市',
    category: 'local',
    accessTime: '秩父盆地・雲海定番スポット',
    lat: 36.0647,
    lon: 139.115,
    basinLat: 35.9917,
    basinLon: 139.0855,
    basinLabel: '眼下（秩父盆地・荒川沿い）',
    memo: '春・秋の秩父雲海で知られる定番スポット（24h駐車可）。発生率・規模とも高く、南東は関東平野の光害がややあるものの上空〜南西の星空は良好。',
  },
  // ■ カテゴリ：「全国ベンチマーク」
  {
    id: 'hiroshima-katsurahama',
    name: '広島・桂浜',
    region: '広島県呉市倉橋島',
    category: 'benchmark',
    accessTime: '★海辺・南天ベンチマーク',
    lat: 34.0987,
    lon: 132.5117,
    basinLat: null,
    basinLon: null,
    basinLabel: '',
    memo: '南天の視界が大きく開けた海辺の星景基準スポット。広島市街の光害が北（背後）にあり、南側は瀬戸内海の暗い海上に抜けているため、他スポットの湿度・雲量比較の基準として活用可能。',
  },
  {
    id: 'fumotoppara',
    name: 'ふもとっぱらキャンプ場',
    region: '静岡県富士宮市',
    category: 'benchmark',
    accessTime: '★高原・富士山エリア定番',
    lat: 35.3963,
    lon: 138.563,
    basinLat: null,
    basinLon: null,
    basinLabel: '',
    memo: '標高約830m。東〜南東に富士山を望み視界が非常に広く、星空・天の川と早朝の朝霧が狙える定番フィールド。',
  },
  {
    id: 'hyogo-takeda',
    name: '兵庫・竹田城跡／立雲峡展望台',
    region: '兵庫県朝来市',
    category: 'benchmark',
    accessTime: '★全国雲海ベンチマーク',
    lat: 35.2953,
    lon: 134.8364,
    basinLat: 35.308,
    basinLon: 134.841,
    basinLabel: '眼下（円山川・和田山盆地）',
    memo: '川霧・盆地型雲海の代表格。晩秋の早朝、円山川からの放射霧と逆転層が揃った時のスコア基準確認用。',
  },
  {
    id: 'miyazaki-kunimigaoka',
    name: '宮崎・国見ヶ丘',
    region: '宮崎県高千穂町',
    category: 'benchmark',
    accessTime: '★全国雲海ベンチマーク',
    lat: 32.7289,
    lon: 131.2747,
    basinLat: 32.7115,
    basinLon: 131.308,
    basinLabel: '眼下（高千穂盆地・五ヶ瀬川沿い）',
    memo: '標高513mから高千穂盆地と阿蘇五岳方面を見渡す九州屈指の雲海名所。盆地底との湿度差・風速条件のベンチマーク用。',
  },
];

export function loadSpotsFromStorage(): Spot[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SPOTS);
    if (!raw) return PRESET_SPOTS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return PRESET_SPOTS;
    return parsed.filter(isValidSpot);
  } catch {
    return PRESET_SPOTS;
  }
}

export function saveSpotsToStorage(spots: Spot[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.SPOTS, JSON.stringify(spots));
  } catch {
    // Ignore storage quota errors
  }
}

export function isValidSpot(item: unknown): item is Spot {
  if (!item || typeof item !== 'object') return false;
  const s = item as Record<string, unknown>;
  return (
    typeof s.id === 'string' &&
    typeof s.name === 'string' &&
    typeof s.lat === 'number' &&
    Number.isFinite(s.lat) &&
    typeof s.lon === 'number' &&
    Number.isFinite(s.lon) &&
    (s.category === 'local' || s.category === 'benchmark')
  );
}

export function loadGearProfile(): string {
  try {
    return localStorage.getItem(STORAGE_KEYS.GEAR_PROFILE) || DEFAULT_GEAR_PROFILE;
  } catch {
    return DEFAULT_GEAR_PROFILE;
  }
}

export function saveGearProfile(profile: string): void {
  try {
    localStorage.setItem(STORAGE_KEYS.GEAR_PROFILE, profile);
  } catch {
    // Ignore storage errors
  }
}

export function parseLatLonPair(input: string): { lat: number; lon: number } | null {
  const cleaned = input.trim().replace(/[()（）]/g, '');
  const parts = cleaned.split(/[,\s、]+/).filter(Boolean);
  if (parts.length < 2) return null;
  const lat = Number(parts[0]);
  const lon = Number(parts[1]);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return { lat: Math.round(lat * 100000) / 100000, lon: Math.round(lon * 100000) / 100000 };
}
