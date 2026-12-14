import React, { useMemo, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Compass, Moon } from 'lucide-react';
import type { CalendarRank, MonthlyCalendarDay, Spot } from '../types/astro';
import { azimuthToCompass, computeMonthlyAstroCalendar, getJstNow } from '../lib/astronomy';
import { RealMoonPhaseSvg } from './AstroVisuals';

interface AnnualCalendarTabProps {
  spot: Spot;
  elevation: number | null;
}

const WEEKDAY_HEADERS = ['日', '月', '火', '水', '木', '金', '土'] as const;

function rankStyle(rank: CalendarRank): string {
  switch (rank) {
    case 'S':
      return 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]';
    case 'A':
      return 'border-[var(--accent-amber)] bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]';
    case 'B':
      return 'border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)]';
    default:
      return 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-muted)]';
  }
}

export const AnnualCalendarTab: React.FC<AnnualCalendarTabProps> = ({ spot, elevation }) => {
  const jstNow = useMemo(() => getJstNow(), []);
  const [monthOffset, setMonthOffset] = useState(0); // 0..11
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);

  const monthOptions = useMemo(() => {
    return Array.from({ length: 12 }, (_, idx) => {
      const totalMonth = jstNow.month - 1 + idx;
      const year = jstNow.year + Math.floor(totalMonth / 12);
      const month = (totalMonth % 12) + 1;
      return { idx, year, month, label: `${year}/${String(month).padStart(2, '0')}` };
    });
  }, [jstNow]);

  const activeMonth = monthOptions[monthOffset] ?? monthOptions[0];

  // Lazy per-month calculation (memoized in astronomy.ts + React useMemo)
  const days = useMemo(() => {
    return computeMonthlyAstroCalendar(
      spot.lat,
      spot.lon,
      elevation ?? 0,
      activeMonth.year,
      activeMonth.month
    );
  }, [spot.lat, spot.lon, elevation, activeMonth.year, activeMonth.month]);

  const leadingEmptyCount = days.length > 0 ? days[0].dayOfWeek : 0;

  const weekendHighlights = useMemo(
    () => days.filter((d) => d.isFriOrSat && (d.weekendRank === 'S' || d.weekendRank === 'A')),
    [days]
  );

  const selectedDay: MonthlyCalendarDay | null = useMemo(() => {
    if (selectedDateKey) {
      const found = days.find((d) => d.dateKey === selectedDateKey);
      if (found) return found;
    }
    return weekendHighlights[0] ?? days[0] ?? null;
  }, [days, selectedDateKey, weekendHighlights]);

  const isMonthOffSeason = useMemo(
    () => days.length > 0 && days.every((d) => d.milkyWayCore5Hours === 0),
    [days]
  );

  return (
    <div className="space-y-4">
      {/* Header & Month Navigation */}
      <section className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] rounded-md p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--text-secondary)]">
              <Calendar className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
              <span>オフライン精密天文計算</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num truncate">
                {spot.name} (標高{elevation !== null ? `${Math.round(elevation)}m` : '0m'})
              </span>
            </div>
            <h2 className="text-lg font-semibold text-[var(--text-primary)] mt-1">
              {activeMonth.year}年 {activeMonth.month}月 年間ベスト時期カレンダー
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setMonthOffset((prev) => Math.max(0, prev - 1));
                setSelectedDateKey(null);
              }}
              disabled={monthOffset === 0}
              aria-label="前の月"
              className="p-2 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 py-1.5 text-xs font-mono-num font-semibold text-[var(--text-primary)] whitespace-nowrap">
              {activeMonth.label}
            </span>
            <button
              type="button"
              onClick={() => {
                setMonthOffset((prev) => Math.min(11, prev + 1));
                setSelectedDateKey(null);
              }}
              disabled={monthOffset === 11}
              aria-label="次の月"
              className="p-2 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 12-month quick selector strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {monthOptions.map((opt) => {
            const active = opt.idx === monthOffset;
            return (
              <button
                key={opt.label}
                type="button"
                onClick={() => {
                  setMonthOffset(opt.idx);
                  setSelectedDateKey(null);
                }}
                className={`px-2.5 py-1.5 text-xs font-mono-num rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] font-semibold'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                {opt.month}月
                {opt.year !== jstNow.year ? `('${String(opt.year).slice(-2)})` : ''}
              </button>
            );
          })}
        </div>

        {/* Season / Legend Strip */}
        <div className="pt-2 border-t border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="text-[var(--text-secondary)]">
            {isMonthOffSeason ? (
              <span className="text-[var(--accent-amber)] font-medium">
                中心部オフシーズン（頭上の淡い『冬の天の川』・オリオン座方面の星景期）
              </span>
            ) : (
              <span>
                金・土の狙い目:{' '}
                {weekendHighlights.length > 0 ? (
                  <span className="font-mono-num text-[var(--accent-primary)] font-semibold">
                    {weekendHighlights
                      .map((d) => `${activeMonth.month}/${d.day}(${WEEKDAY_HEADERS[d.dayOfWeek]}:${d.weekendRank})`)
                      .join(' · ')}
                  </span>
                ) : (
                  <span className="text-[var(--text-muted)]">今月の週末は月明かり強め</span>
                )}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1">
              <span className="inline-block w-3 h-1.5 rounded-sm bg-[var(--accent-primary)]" />
              暗夜バー
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block w-2 h-2 rounded-full bg-[var(--svg-mw-core)]" />
              天の川コア10°+可
            </span>
            <span className="font-mono-num">金土: S/A/B/C</span>
          </div>
        </div>
      </section>

      {/* Mobile-First 7-Column Illustrated Calendar Grid (100% fits iPhone width without horizontal scroll) */}
      <section className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] rounded-md overflow-hidden">
        <div className="grid grid-cols-7 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
          {WEEKDAY_HEADERS.map((label, i) => (
            <div
              key={label}
              className={`py-2 text-center text-[11px] sm:text-xs font-semibold ${
                i === 5 || i === 6
                  ? 'text-[var(--accent-amber)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              {label}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7">
          {Array.from({ length: leadingEmptyCount }).map((_, idx) => (
            <div
              key={`empty-${idx}`}
              className="min-h-[72px] sm:min-h-[92px] border-b border-r border-[var(--border-hairline)] bg-[var(--bg-canvas)]/60"
            />
          ))}

          {days.map((d) => {
            const isSelected = selectedDay?.dateKey === d.dateKey;
            const isToday = d.dateKey === jstNow.dateKey;
            const darkPct = Math.min(100, Math.round((d.darkWindowHours / 11) * 100));
            const hasMwCore = !d.isOffSeason && d.milkyWayCore10Hours > 0;

            return (
              <button
                key={d.dateKey}
                type="button"
                onClick={() => setSelectedDateKey(d.dateKey)}
                aria-label={`${activeMonth.month}月${d.day}日 月齢${d.moonAge.toFixed(1)} 暗夜${d.darkWindowHours}時間`}
                className={`min-h-[72px] sm:min-h-[92px] p-1 sm:p-2 text-left border-b border-r border-[var(--border-hairline)] transition-colors flex flex-col justify-between cursor-pointer ${
                  isSelected
                    ? 'bg-[var(--bg-hover)] ring-1 ring-inset ring-[var(--accent-primary)]'
                    : d.isFriOrSat && (d.weekendRank === 'S' || d.weekendRank === 'A')
                      ? 'bg-[var(--bg-surface-elevated)] hover:bg-[var(--bg-hover)]'
                      : 'bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-elevated)]'
                }`}
              >
                {/* Row 1: Day number + Weekend S/A/B/C rank */}
                <div className="flex items-center justify-between gap-0.5 w-full">
                  <span
                    className={`text-[11px] sm:text-xs font-mono-num font-semibold leading-none ${
                      isToday
                        ? 'text-[var(--accent-primary)] underline'
                        : d.isFriOrSat
                          ? 'text-[var(--accent-amber)]'
                          : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {d.day}
                  </span>

                  {d.weekendRank && (
                    <span
                      className={`px-1 py-0.5 text-[9px] sm:text-[10px] font-mono-num font-bold leading-none rounded border ${rankStyle(d.weekendRank)}`}
                    >
                      {d.weekendRank}
                    </span>
                  )}
                </div>

                {/* Row 2: Realistic Moon Phase SVG */}
                <div className="flex items-center justify-center my-0.5 sm:my-1">
                  <RealMoonPhaseSvg
                    moonAge={d.moonAge}
                    illumination={d.moonIllumination}
                    size={22}
                    className="sm:w-7 sm:h-7"
                  />
                </div>

                {/* Row 3: Dark Window Mini Bar + Milky Way Core Glowing Dot */}
                <div className="w-full space-y-0.5">
                  <div className="flex items-center gap-1">
                    <div className="flex-1 h-1.5 rounded-full bg-[var(--bg-canvas)] border border-[var(--border-hairline)] overflow-hidden">
                      <div
                        style={{ width: `${darkPct}%` }}
                        className={`h-full ${
                          hasMwCore
                            ? 'bg-[var(--accent-primary)]'
                            : d.darkWindowHours >= 4
                              ? 'bg-[var(--accent-indigo)]'
                              : 'bg-[var(--text-muted)]'
                        }`}
                      />
                    </div>
                    {hasMwCore && (
                      <span
                        title={`天の川コア10°+ ${d.milkyWayCore10Hours.toFixed(1)}h`}
                        className="w-2 h-2 rounded-full bg-[var(--svg-mw-core)] shrink-0 shadow-[0_0_5px_var(--svg-mw-core)]"
                      />
                    )}
                  </div>
                  <div className="hidden sm:flex items-center justify-between text-[10px] font-mono-num text-[var(--text-muted)] leading-none">
                    <span>暗{d.darkWindowHours.toFixed(0)}h</span>
                    <span>
                      {hasMwCore ? `銀${d.milkyWayCore10Hours.toFixed(1)}h` : `齢${d.moonAge.toFixed(0)}`}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Illustrated Selected Day Detail Panel (Directly Below Calendar) */}
      {selectedDay && (
        <section
          aria-label="選択日の詳細天文パネル"
          className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] rounded-md p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-hairline)]">
            <div className="flex items-center gap-2.5">
              <RealMoonPhaseSvg
                moonAge={selectedDay.moonAge}
                illumination={selectedDay.moonIllumination}
                size={34}
              />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm sm:text-base font-mono-num font-semibold text-[var(--text-primary)]">
                    {activeMonth.year}年{activeMonth.month}月{selectedDay.day}日({WEEKDAY_HEADERS[selectedDay.dayOfWeek]}) の夜
                  </span>
                  {selectedDay.weekendRank && (
                    <span
                      className={`px-2 py-0.5 text-xs font-mono-num font-bold rounded border ${rankStyle(selectedDay.weekendRank)}`}
                    >
                      週末ランク {selectedDay.weekendRank}
                    </span>
                  )}
                </div>
                <div className="text-xs font-mono-num text-[var(--text-secondary)]">
                  月齢 {selectedDay.moonAge.toFixed(1)} · 輝面比 {selectedDay.moonIllumination.toFixed(0)}% · 月出 {selectedDay.moonriseLabel} / 月入 {selectedDay.moonsetLabel}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            {/* Dark Window visual meter */}
            <div className="p-3 rounded bg-[var(--bg-canvas)] border border-[var(--border-hairline)] space-y-1.5">
              <div className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                <Moon className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
                <span>完全暗夜（ダークウィンドウ）</span>
              </div>
              <div className="font-mono-num text-base font-bold text-[var(--text-primary)]">
                {selectedDay.darkWindowHours.toFixed(1)} 時間
                <span className="text-xs font-normal text-[var(--text-secondary)] ml-1.5">
                  ({selectedDay.darkWindowRange})
                </span>
              </div>
              <div className="h-2 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] overflow-hidden">
                <div
                  style={{ width: `${Math.min(100, Math.round((selectedDay.darkWindowHours / 11) * 100))}%` }}
                  className="h-full bg-[var(--accent-primary)]"
                />
              </div>
            </div>

            {/* Milky Way Core 10°+ visual meter */}
            <div className="p-3 rounded bg-[var(--bg-canvas)] border border-[var(--border-hairline)] space-y-1.5">
              <div className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                <Compass className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
                <span>天の川コア好機（高度10°以上）</span>
              </div>
              <div className="font-mono-num text-base font-bold text-[var(--text-primary)]">
                {selectedDay.isOffSeason
                  ? '中心部オフシーズン'
                  : `${selectedDay.milkyWayCore10Hours.toFixed(1)} 時間`}
                {!selectedDay.isOffSeason && selectedDay.milkyWayCore10Hours > 0 && (
                  <span className="text-xs font-normal text-[var(--accent-primary)] ml-1.5">
                    ({selectedDay.milkyWayCore10Range})
                  </span>
                )}
              </div>
              <div className="font-mono-num text-[11px] text-[var(--text-secondary)]">
                {selectedDay.peakCoreTime && selectedDay.peakCoreAlt > -90
                  ? `ピーク ${selectedDay.peakCoreTime} · 高度${selectedDay.peakCoreAlt.toFixed(1)}° (${azimuthToCompass(selectedDay.peakCoreAz)})`
                  : '暗夜中の銀河中心は地平線下'}
              </div>
            </div>

            {/* Season & Shooting Guidance */}
            <div className="p-3 rounded bg-[var(--bg-canvas)] border border-[var(--border-hairline)] space-y-1.5">
              <div className="text-[var(--text-secondary)]">シーズン＆撮影ガイド</div>
              <div className="text-[var(--text-primary)] leading-relaxed">
                {selectedDay.seasonNote}
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
