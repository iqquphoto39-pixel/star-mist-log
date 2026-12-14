import type { Spot } from '../types/astro';

export const DEFAULT_GEAR_PROFILE = 'フルサイズ一眼 + 24mm F1.8 / 35mm F1.4';

export const STORAGE_KEYS = {
  SPOTS: 'hoshigiri_spots_v1',
  GEAR_PROFILE: 'hoshigiri_gear_profile_v1',
  RED_VISION: 'hoshigiri_red_vision_v1',
  SELECTED_SPOT: 'hoshigiri_selected_spot_v1',
} as const;

export const PRESET_SPOTS: Spot[] = [
  // ■ カテゴリ：「星空・天の川スポット」（公式出典付きの有名観望地）
  {
    id: 'bisei-observatory',
    name: '美星天文台（岡山・美星町）',
    region: '岡山県井原市美星町',
    category: 'local',
    accessTime: '星空保護区（DarkSky Community）',
    lat: 34.672,
    lon: 133.5454,
    basinLat: null,
    basinLon: null,
    basinLabel: '',
    memo: 'アジア初の星空保護区（ダークスカイ・コミュニティ部門）に認定された美星町の天文台周辺。光害防止条例により全天の暗さが保たれている。',
    sourceUrl: 'https://www.bao.city.ibara.okayama.jp/',
  },
  {
    id: 'iriomote-ishigaki',
    name: '西表石垣国立公園（石垣島北部）',
    region: '沖縄県石垣市',
    category: 'local',
    accessTime: '星空保護区（DarkSky Park）',
    lat: 24.536,
    lon: 124.289,
    basinLat: null,
    basinLon: null,
    basinLabel: '',
    memo: '国内初の星空保護区（ダークスカイ・パーク部門）に認定された国立公園エリア。低緯度のため南天の天の川中心部が高く昇る。',
    sourceUrl: 'https://www.env.go.jp/nature/nationalparks/list/iriomote-ishigaki/',
  },
  {
    id: 'nobeyama-observatory',
    name: '野辺山高原（国立天文台周辺）',
    region: '長野県南佐久郡南牧村',
    category: 'local',
    accessTime: '標高約1,350mの高地観望地',
    lat: 35.9442,
    lon: 138.4722,
    basinLat: null,
    basinLon: null,
    basinLabel: '',
    memo: '標高約1,350mの八ヶ岳山麓に広がる高原エリア。空気が澄みやすく、夏〜秋の天の川から冬の星座まで広く観測できる。',
    sourceUrl: 'https://www.nro.nao.ac.jp/',
  },
  // ■ カテゴリ：「全国ベンチマーク」（雲海・展望・観望地ベンチマーク）
  {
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
    memo: '屈斜路湖を見下ろす阿寒摩周国立公園の展望峠。放射冷却と無風条件が揃う早朝にカルデラ全体を満たす雲海が発生しやすい。',
    sourceUrl: 'https://www.town.bihoro.hokkaido.jp/',
  },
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
    sourceUrl: 'https://kure-trip.jp/spots/105',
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
    sourceUrl: 'https://fumotoppara.net/',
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
    sourceUrl: 'https://www.city.asago.hyogo.jp/site/takedacastle/',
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
    sourceUrl: 'https://takachiho-kanko.info/feature/kunimigaoka/',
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
