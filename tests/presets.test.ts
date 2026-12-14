import { describe, expect, it } from 'vitest';
import { PRESET_SPOTS, STORAGE_KEYS } from '../src/data/presets';

const REMOVED_KEYWORDS = ['奥多摩', '上野原', '飯能', '顔振', '秩父', '美の山', '棡原'];

describe('preset spots', () => {
  it('excludes all removed personal-area spot names and keywords', () => {
    const serialized = JSON.stringify(PRESET_SPOTS);
    for (const keyword of REMOVED_KEYWORDS) {
      expect(serialized).not.toContain(keyword);
    }
  });

  it('contains the 4 imported famous spots and 4 retained benchmark spots without duplicating Kunimigaoka', () => {
    expect(PRESET_SPOTS).toHaveLength(8);
    expect(PRESET_SPOTS[0].id).toBe('bisei-observatory');
    expect(PRESET_SPOTS[0].name).toContain('美星天文台');

    const ids = PRESET_SPOTS.map((s) => s.id);
    expect(ids).toEqual([
      'bisei-observatory',
      'iriomote-ishigaki',
      'nobeyama-observatory',
      'bihoro-pass',
      'hiroshima-katsurahama',
      'fumotoppara',
      'hyogo-takeda',
      'miyazaki-kunimigaoka',
    ]);

    const kunimigaokaEntries = PRESET_SPOTS.filter((s) => s.name.includes('国見ヶ丘'));
    expect(kunimigaokaEntries).toHaveLength(1);
  });

  it('attaches an official HTTPS sourceUrl to every preset spot', () => {
    for (const spot of PRESET_SPOTS) {
      expect(spot.sourceUrl, `${spot.id} should have sourceUrl`).toBeTruthy();
      expect(spot.sourceUrl).toMatch(/^https:\/\//);
    }
  });

  it('preserves public localStorage keys for backward compatibility', () => {
    expect(STORAGE_KEYS).toEqual({
      SPOTS: 'hoshigiri_spots_v1',
      GEAR_PROFILE: 'hoshigiri_gear_profile_v1',
      RED_VISION: 'hoshigiri_red_vision_v1',
      SELECTED_SPOT: 'hoshigiri_selected_spot_v1',
    });
  });
});
