import * as Astronomy from 'astronomy-engine';
import { describe, expect, it } from 'vitest';
import {
  azimuthToCompass,
  classifyMilkyWayComposition,
  computeInstantAstro,
  computeMonthlyAstroCalendar,
  computeMoonAgeDays,
  formatHourRange,
  formatJstTime,
  formatShortJapaneseDate,
  getDayOfWeekJst,
  getJstDateKey,
  makeJstDate,
  parseJstIsoToDate,
} from '../src/lib/astronomy';

describe('astronomy pure calculations', () => {
  it('maps azimuth angles including wrap-around and negatives to 16-point Japanese compass', () => {
    expect(azimuthToCompass(0)).toBe('北');
    expect(azimuthToCompass(90)).toBe('東');
    expect(azimuthToCompass(180)).toBe('南');
    expect(azimuthToCompass(270)).toBe('西');
    expect(azimuthToCompass(359)).toBe('北');
    expect(azimuthToCompass(-90)).toBe('西');
  });

  it('parses and formats JST timestamps accurately', () => {
    const dt = parseJstIsoToDate('2026-06-15T22:00');
    expect(dt.toISOString()).toBe('2026-06-15T13:00:00.000Z');
    expect(formatJstTime(dt)).toBe('22:00');
    expect(getJstDateKey(dt)).toBe('2026-06-15');
    expect(getDayOfWeekJst('2026-06-15')).toBe(1); // Monday
    expect(formatShortJapaneseDate('2026-06-15')).toBe('6/15(月)');
  });

  it('classifies Milky Way core composition regimes', () => {
    expect(classifyMilkyWayComposition(2, 140).type).toBe('below_horizon');
    expect(classifyMilkyWayComposition(12, 135).type).toBe('rising');
    expect(classifyMilkyWayComposition(25, 180).type).toBe('culmination');
    expect(classifyMilkyWayComposition(15, 220).type).toBe('standing');
    expect(classifyMilkyWayComposition(10, 90).type).toBe('visible_other');
  });

  it('formats contiguous hour ranges and handles empty input', () => {
    expect(formatHourRange([])).toBe('なし');
    expect(formatHourRange([21, 22, 23])).toBe('21:00〜00:00');
    expect(formatHourRange([2, 3, 4])).toBe('02:00〜05:00');
  });

  it('computes astronomical night and elevated galactic core on a summer new-moon night', () => {
    // Bisei Observatory (Okayama, Japan): 2026-06-15 around new moon at midnight JST
    const observer = new Astronomy.Observer(34.672, 133.5454, 420);
    const midnight = makeJstDate(2026, 6, 16, 0, 0);
    const metrics = computeInstantAstro(midnight, observer);

    expect(metrics.sunAltitude).toBeLessThan(-18);
    expect(metrics.isAstronomicalNight).toBe(true);
    expect(metrics.isDarkWindow).toBe(true);
    expect(metrics.galacticAltitude).toBeGreaterThan(20);
    expect(metrics.isMilkyWayCoreTime).toBe(true);
    expect(metrics.isMilkyWayCoreIdeal).toBe(true);
    expect(metrics.moonAge).toBeGreaterThanOrEqual(0);
    expect(metrics.moonAge).toBeLessThan(30.5);
  });

  it('computes daytime sun altitude as non-astronomical night', () => {
    const observer = new Astronomy.Observer(35.9442, 138.4722, 1350);
    const noon = makeJstDate(2026, 6, 15, 12, 0);
    const metrics = computeInstantAstro(noon, observer);

    expect(metrics.sunAltitude).toBeGreaterThan(50);
    expect(metrics.isAstronomicalNight).toBe(false);
    expect(metrics.isDarkWindow).toBe(false);
    expect(metrics.isMilkyWayCoreTime).toBe(false);
  });

  it('computes moon age within a lunar synodic month', () => {
    const age = computeMoonAgeDays(makeJstDate(2026, 7, 1, 0, 0));
    expect(age).toBeGreaterThanOrEqual(0);
    expect(age).toBeLessThan(30.5);
  });

  it('builds a full monthly astronomical calendar with valid ranks', () => {
    const days = computeMonthlyAstroCalendar(34.672, 133.5454, 420, 2026, 6);
    expect(days).toHaveLength(30);
    expect(days[0].dateKey).toBe('2026-06-01');
    expect(days[29].dateKey).toBe('2026-06-30');
    for (const d of days) {
      expect(['S', 'A', 'B', 'C']).toContain(d.generalRank);
      expect(d.darkWindowHours).toBeGreaterThanOrEqual(0);
      if (d.isFriOrSat) {
        expect(d.weekendRank).toBe(d.generalRank);
      } else {
        expect(d.weekendRank).toBeNull();
      }
    }
    // June should contain peak Milky Way core nights
    expect(days.some((d) => d.milkyWayCore10Hours >= 2.5)).toBe(true);
  });
});
